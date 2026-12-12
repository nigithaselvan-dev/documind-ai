# DocuMind AI

A document question-answering application that allows users to upload PDF documents and ask questions about their contents. Answers are generated using retrieved document passages and include source document and page references.

## Features

- User signup, login, logout and password reset using Supabase Auth.
- PDF upload with a 25 MB file-size limit.
- PDF text extraction with page-number tracking.
- Text chunking with overlapping sections for retrieval.
- Gemini embedding generation and vector similarity search.
- AI-generated answers grounded in retrieved document content.
- Source citations containing document names and page numbers.
- Document versioning when a user uploads a PDF with the same filename.
- Document deletion across all versions, including associated chunks and embeddings.
- User-scoped database and storage access.
- Basic prompt-injection mitigation by treating document contents as untrusted evidence.

## Technology Stack

**Frontend**
- Next.js 16
- React 19
- TypeScript
- Tailwind CSS 4
- Supabase JavaScript client

**Backend**
- Node.js
- Express 5
- TypeScript
- Multer
- pdf-parse

**Database, Authentication and Storage**
- Supabase Auth
- PostgreSQL
- Supabase Storage
- pgvector

**AI**
- Google Gemini API
- Embedding model: `gemini-embedding-001`
- Embedding dimensions: 768
- Answer generation model: `gemini-3.5-flash-lite`

## Architecture

1. The user signs in through Supabase Auth.
2. The frontend sends authenticated requests to the Express backend using the user's access token.
3. The backend validates the token and creates a user-scoped Supabase client.
4. During upload, the backend validates the PDF, extracts text page by page and divides it into overlapping chunks.
5. Gemini generates embeddings for the extracted chunks.
6. The PDF is stored in a private Supabase Storage bucket. Document metadata, chunks and embeddings are stored in PostgreSQL.
7. When a user asks a question, the backend generates a query embedding and searches the authenticated user's current document chunks using the `match_document_chunks` database function.
8. Retrieved passages are sent to Gemini with instructions to answer only from the supplied evidence.
9. The response includes source document names and page numbers for citations.

## Project Structure

```text
documind-ai/
├── client/
│   ├── src/
│   │   ├── app/
│   │   │   ├── dashboard/
│   │   │   ├── forgot-password/
│   │   │   ├── reset-password/
│   │   │   └── page.tsx
│   │   ├── components/
│   │   └── lib/
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── lib/
│   │   ├── middleware/
│   │   ├── routes/
│   │   └── index.ts
│   └── package.json
│
├── .gitignore
└── README.md
```

## Prerequisites

- Node.js and npm
- A Supabase project
- A Google Gemini API key

## Environment Configuration

Create `client/.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
NEXT_PUBLIC_API_URL=http://127.0.0.1:5000
```

Create `server/.env`:

```env
SUPABASE_URL=your_supabase_project_url
SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
PORT=5000
GEMINI_API_KEY=your_gemini_api_key
```

Do not commit environment files or expose API keys.

## Supabase Configuration

Before running the application, configure the Supabase project with:

- Supabase Auth enabled.
- A private Storage bucket named `user-documents`.
- A `documents` table containing document ownership, version, storage path and processing status.
- A `document_chunks` table containing document ownership, page number, chunk content and a 768-dimensional vector embedding.
- Row Level Security policies restricting document and chunk access to their owners.
- Storage policies restricting PDF upload, read and deletion to the authenticated user's storage folder.
- The `match_document_chunks` PostgreSQL function for similarity-based retrieval.
- A composite foreign key from `(document_id, user_id)` in `document_chunks` to `(id, user_id)` in `documents`, with `ON DELETE CASCADE`.

The vector extension and required database indexes must also be enabled.

## Run Locally

### 1. Install frontend dependencies

```bash
cd client
npm install
npm run dev
```

Frontend: http://localhost:3000

### 2. Install backend dependencies

Open another terminal:

```bash
cd server
npm install
npm run dev
```

Backend: http://127.0.0.1:5000

### 3. Production builds

Frontend:

```bash
cd client
npm run build
```

Backend:

```bash
cd server
npm run build
```

## Document Versioning

When a user uploads a PDF with an existing filename, the backend creates a new version within the same document group.

The new document is processed before it is marked as current. Previous versions are marked inactive, and retrieval is restricted to current, ready documents.

Deleting a document removes all versions in its document group. The database foreign key cascades deletion to associated chunks and embeddings.

## Security Considerations

- Backend endpoints require a valid Supabase access token.
- Database operations use a user-scoped Supabase client.
- Document and chunk queries include user ownership restrictions.
- Storage is configured as private.
- Uploaded files are checked for PDF MIME type, size and PDF signature.
- Document content is treated as untrusted input in the AI prompt.
- API keys are kept in environment variables.

## Design Decisions and Trade-offs

**Chunking:** Text is divided into 1,200-character chunks with 150-character overlap. This keeps passages manageable while preserving some surrounding context.

**Embeddings:** A 768-dimensional Gemini embedding representation is used to support vector similarity search.

**Retrieval:** The current implementation retrieves up to five matching chunks using a similarity threshold of 0.35. This balances context size and relevance, but may need tuning for different document types.

**Versioning:** Matching filenames are treated as document replacements. This is simple to use, but simultaneous uploads with the same filename are not handled transactionally.

**PDF processing:** Text extraction preserves page references, but scanned PDFs require OCR, which is not currently included.

## Limitations and Future Improvements

- Add OCR for scanned PDFs.
- Improve table extraction and layout-aware chunking for complex PDFs.
- Use database transactions or atomic RPC operations for version activation.
- Improve recovery for failures during storage deletion and database deletion.
- Add stronger prompt-injection defenses and output validation.
- Add automated tests for authentication, document ownership, versioning and deletion.
- Tune retrieval thresholds and evaluate answer accuracy on a larger document set.

## AI Integration Error Identified

During integration, the initially configured Gemini answer-generation model returned a 404 response indicating that it was unavailable to new users. The model configuration was changed to `gemini-3.5-flash-lite`, which was available in the tested environment, and the chat flow was verified afterward.

## Current Verification

- Frontend production build completed successfully.
- Backend TypeScript build completed successfully.
- PDF upload and chat responses were tested.
- Page-based citations appeared in chat responses.
- Re-uploading the same filename created version 2 and marked version 1 inactive.
- Git commits were created for the application source code.

Additional testing is required for cross-user isolation, deletion recovery, old-version exclusion and prompt-injection resistance.

## Repository

Add your GitHub repository URL here before submission.

## Demo

Add your demo video link here before submission.
