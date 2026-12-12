import { embedTexts } from "../lib/gemini.js";
import { Router, Response } from "express";
import { randomUUID } from "crypto";
import pdfParse from "pdf-parse";

import {
  requireAuth,
  AuthenticatedRequest,
} from "../middleware/auth.js";

import { uploadPdf } from "../middleware/upload.js";
import { createUserSupabaseClient } from "../lib/userSupabase.js";

const router = Router();

const BUCKET = "user-documents";
const MAX_FILE_SIZE = 25 * 1024 * 1024;

function getRequest(req: any) {
  return req as AuthenticatedRequest;
}

function splitText(text: string, chunkSize = 1200, overlap = 150) {
  const chunks: string[] = [];
  const cleanText = text.replace(/\s+/g, " ").trim();

  let start = 0;

  while (start < cleanText.length) {
    const end = Math.min(start + chunkSize, cleanText.length);
    const chunk = cleanText.slice(start, end).trim();

    if (chunk) chunks.push(chunk);

    if (end >= cleanText.length) break;

    start = end - overlap;
  }

  return chunks;
}

// List the current user's documents
router.get("/", requireAuth, async (req, res: Response) => {
  try {
    const authenticatedRequest = getRequest(req);
    const user = authenticatedRequest.user!;
    const supabase = createUserSupabaseClient(
      authenticatedRequest.accessToken!
    );

    const { data, error } = await supabase
      .from("documents")
      .select(
        "id, title, original_filename, file_size, status, version, created_at"
      )
      .eq("user_id", user.id)
      .eq("is_current", true)
      .order("created_at", { ascending: false });

    if (error) throw error;

    res.json({
      success: true,
      documents: data,
    });
  } catch (error) {
    console.error("Document listing error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to load documents.",
    });
  }
});

// Upload and process a PDF
// Upload a PDF and create a new version when the filename already exists.
router.post(
  "/upload",
  requireAuth,
  uploadPdf.single("file"),
  async (req, res: Response) => {
    const authenticatedRequest = getRequest(req);
    const user = authenticatedRequest.user!;
    const supabase = createUserSupabaseClient(
      authenticatedRequest.accessToken!
    );

    let storagePath: string | null = null;
    let documentId: string | null = null;
    let previousDocumentId: string | null = null;

    try {
      const file = req.file;

      if (!file) {
        res.status(400).json({
          success: false,
          message: "Please select a PDF file.",
        });
        return;
      }

      if (file.size > MAX_FILE_SIZE) {
        res.status(400).json({
          success: false,
          message: "PDF must be 25 MB or smaller.",
        });
        return;
      }

      if (file.buffer.subarray(0, 5).toString() !== "%PDF-") {
        res.status(400).json({
          success: false,
          message: "The uploaded file is not a valid PDF.",
        });
        return;
      }

      // Extract text while preserving page numbers.
      const pageTexts: string[] = [];

      const parsed = await pdfParse(file.buffer, {
        pagerender: async (page: any) => {
          const content = await page.getTextContent();

          const pageText = content.items
            .map((item: any) => item.str || "")
            .join(" ")
            .trim();

          pageTexts.push(pageText);
          return pageText;
        },
      });

      if (!parsed.numpages || !pageTexts.some((text) => text.trim())) {
        res.status(422).json({
          success: false,
          message:
            "No extractable text was found. Scanned PDFs need OCR support.",
        });
        return;
      }

      const safeFilename = file.originalname
        .replace(/[^\w.-]/g, "_")
        .slice(0, 150);

      // Find the current document with the same original filename.
      const { data: previousDocument, error: previousError } =
        await supabase
          .from("documents")
          .select("id, document_group_id, version")
          .eq("user_id", user.id)
          .eq("original_filename", file.originalname)
          .eq("is_current", true)
          .maybeSingle();

      if (previousError) throw previousError;

      const newDocumentId = randomUUID();
      documentId = newDocumentId;

      const documentGroupId =
        previousDocument?.document_group_id ?? randomUUID();

      const nextVersion = previousDocument
        ? previousDocument.version + 1
        : 1;

      previousDocumentId = previousDocument?.id ?? null;

      storagePath =
        `${user.id}/${newDocumentId}/${safeFilename}`;

      // Upload the new PDF to private storage.
      const { error: storageError } = await supabase.storage
        .from(BUCKET)
        .upload(storagePath, file.buffer, {
          contentType: "application/pdf",
          upsert: false,
        });

      if (storageError) throw storageError;

      // Keep the new version inactive until processing succeeds.
      const { error: insertError } = await supabase
        .from("documents")
        .insert({
          id: newDocumentId,
          user_id: user.id,
          document_group_id: documentGroupId,
          version: nextVersion,
          is_current: false,
          title: safeFilename.replace(/\.pdf$/i, ""),
          original_filename: file.originalname,
          storage_path: storagePath,
          mime_type: "application/pdf",
          file_size: file.size,
          status: "processing",
        });

      if (insertError) throw insertError;

      // Split extracted text into page-specific chunks.
      const chunkRows: {
        document_id: string;
        user_id: string;
        chunk_index: number;
        page_number: number;
        content: string;
      }[] = [];

      let chunkIndex = 0;

      pageTexts.forEach((pageText, pageIndex) => {
        const pageChunks = splitText(pageText);

        pageChunks.forEach((content) => {
          chunkRows.push({
            document_id: newDocumentId,
            user_id: user.id,
            chunk_index: chunkIndex++,
            page_number: pageIndex + 1,
            content,
          });
        });
      });

      // Generate and save embeddings in batches.
      for (let i = 0; i < chunkRows.length; i += 10) {
        const batch = chunkRows.slice(i, i + 10);

        const embeddings = await embedTexts(
          batch.map((chunk) => chunk.content),
          "RETRIEVAL_DOCUMENT"
        );

        const rowsWithEmbeddings = batch.map((chunk, index) => ({
          ...chunk,
          embedding: `[${embeddings[index].join(",")}]`,
        }));

        const { error: chunkError } = await supabase
          .from("document_chunks")
          .insert(rowsWithEmbeddings);

        if (chunkError) throw chunkError;
      }

      // Mark the new document as processed, but not yet current.
      const { error: readyError } = await supabase
        .from("documents")
        .update({
          status: "ready",
          updated_at: new Date().toISOString(),
        })
        .eq("id", newDocumentId)
        .eq("user_id", user.id);

      if (readyError) throw readyError;

      // Deactivate the previous version only after successful processing.
      if (previousDocumentId) {
        const { error: oldVersionError } = await supabase
          .from("documents")
          .update({
            is_current: false,
            updated_at: new Date().toISOString(),
          })
          .eq("id", previousDocumentId)
          .eq("user_id", user.id);

        if (oldVersionError) throw oldVersionError;
      }

      // Activate the new version.
      const { error: activateError } = await supabase
        .from("documents")
        .update({
          is_current: true,
          updated_at: new Date().toISOString(),
        })
        .eq("id", newDocumentId)
        .eq("user_id", user.id);

      if (activateError) {
        // Restore the previous version if activation fails.
        if (previousDocumentId) {
          await supabase
            .from("documents")
            .update({ is_current: true })
            .eq("id", previousDocumentId)
            .eq("user_id", user.id);
        }

        throw activateError;
      }

      res.status(201).json({
        success: true,
        message: "PDF uploaded and processed successfully.",
        document: {
          id: newDocumentId,
          title: safeFilename,
          version: nextVersion,
          pages: parsed.numpages,
          chunks: chunkRows.length,
          status: "ready",
        },
      });
    } catch (error) {
      console.error("PDF upload error:", error);

      // Restore the previous version if the new upload failed.
      if (previousDocumentId) {
        await supabase
          .from("documents")
          .update({ is_current: true })
          .eq("id", previousDocumentId)
          .eq("user_id", user.id);
      }

      // Delete partial database records; chunks cascade automatically.
      if (documentId) {
        await supabase
          .from("documents")
          .delete()
          .eq("id", documentId)
          .eq("user_id", user.id);
      }

      // Remove the newly uploaded PDF.
      if (storagePath) {
        const { error: cleanupError } = await supabase.storage
          .from(BUCKET)
          .remove([storagePath]);

        if (cleanupError) {
          console.error("Storage cleanup error:", cleanupError);
        }
      }

      res.status(500).json({
        success: false,
        message: "PDF upload or processing failed.",
      });
    }
  }
);

// Delete a document. The composite FK cascades to its chunks.
// Delete a document and all versions in its document group.
router.delete("/:id", requireAuth, async (req, res: Response) => {
  try {
    const authenticatedRequest = getRequest(req);
    const user = authenticatedRequest.user!;

    const supabase = createUserSupabaseClient(
      authenticatedRequest.accessToken!
    );

    const documentId = req.params.id;

    // Verify ownership and get the document group.
    const { data: selectedDocument, error: findError } =
      await supabase
        .from("documents")
        .select("id, document_group_id")
        .eq("id", documentId)
        .eq("user_id", user.id)
        .single();

    if (findError || !selectedDocument) {
      res.status(404).json({
        success: false,
        message: "Document not found.",
      });
      return;
    }

    // Find every version belonging to this document group.
    const { data: versions, error: versionsError } = await supabase
      .from("documents")
      .select("id, storage_path")
      .eq("document_group_id", selectedDocument.document_group_id)
      .eq("user_id", user.id);

    if (versionsError) throw versionsError;

    if (!versions || versions.length === 0) {
      res.status(404).json({
        success: false,
        message: "Document versions not found.",
      });
      return;
    }

    // Remove all stored PDF files in this version group.
    const storagePaths = versions.map(
      (version) => version.storage_path
    );

    const { error: storageError } = await supabase.storage
      .from(BUCKET)
      .remove(storagePaths);

    if (storageError) throw storageError;

    // Delete all version records. Their chunks cascade automatically.
    const { error: deleteError } = await supabase
      .from("documents")
      .delete()
      .eq("document_group_id", selectedDocument.document_group_id)
      .eq("user_id", user.id);

    if (deleteError) throw deleteError;

    res.json({
      success: true,
      message:
        "Document and all its versions, chunks and embeddings deleted successfully.",
    });
  } catch (error) {
    console.error("Document deletion error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to delete document.",
    });
  }
});
// Generate embeddings for an already uploaded document.
router.post("/:id/reindex", requireAuth, async (req, res) => {
  try {
    const authenticatedRequest = getRequest(req);
    const user = authenticatedRequest.user!;

    const supabase = createUserSupabaseClient(
      authenticatedRequest.accessToken!
    );

    const documentId = req.params.id;

    const { data: document, error: documentError } = await supabase
      .from("documents")
      .select("id, title, status")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (documentError || !document) {
      res.status(404).json({
        success: false,
        message: "Document not found.",
      });
      return;
    }

    const { data: chunks, error: chunksError } = await supabase
      .from("document_chunks")
      .select("id, content")
      .eq("document_id", documentId)
      .eq("user_id", user.id)
      .order("chunk_index", { ascending: true });

    if (chunksError) throw chunksError;

    if (!chunks || chunks.length === 0) {
      res.status(422).json({
        success: false,
        message: "No text chunks found for this document.",
      });
      return;
    }

    let processed = 0;

    for (let i = 0; i < chunks.length; i += 10) {
      const batch = chunks.slice(i, i + 10);

      const embeddings = await embedTexts(
        batch.map((chunk) => chunk.content),
        "RETRIEVAL_DOCUMENT"
      );

      for (let j = 0; j < batch.length; j++) {
        const { error: updateError } = await supabase
          .from("document_chunks")
          .update({
            embedding: `[${embeddings[j].join(",")}]`,
          })
          .eq("id", batch[j].id)
          .eq("document_id", documentId)
          .eq("user_id", user.id);

        if (updateError) throw updateError;

        processed++;
      }
    }

    res.json({
      success: true,
      message: "Document embeddings generated successfully.",
      documentId,
      processedChunks: processed,
    });
  } catch (error) {
    console.error("Document reindexing error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to generate document embeddings.",
    });
  }
});
export default router;
