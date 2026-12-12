# AI Usage – DocuMind AI

## 1. AI tools used

### ChatGPT
Used during development for:
- Understanding the application architecture and implementation steps.
- Debugging TypeScript, Express and Next.js issues.
- Reviewing database design, authentication and Row-Level Security.
- Preparing project documentation and testing checklists.

### Google Gemini API
Integrated into the application for:
- Generating document and query embeddings using `gemini-embedding-001`.
- Generating answers from retrieved document passages using `gemini-3.5-flash-lite`.

## 2. Main prompts and instructions

The following are representative prompts used to guide development and testing:

**Application architecture**
- Help design a TypeScript application using Next.js, Tailwind CSS and an Express backend.
- Implement PDF upload, text extraction, chunking, embeddings and retrieval-augmented question answering.

**Document retrieval**
- Retrieve relevant document chunks using vector similarity search.
- Generate answers based on the retrieved document context.
- Include source document names and page references.
- If the supplied context does not contain the answer, state that the information is unavailable.

**Security**
- Ensure authenticated users can access only their own documents and conversations.
- Apply database-level Row-Level Security policies.
- Validate uploaded PDF files and protect API routes using authentication.

**Testing**
- Verify PDF upload, retrieval, citations, document version replacement, deletion and persistent chat history.
- Check that answers are supported by retrieved document content.

## 3. AI integration issue caught during development

During Gemini integration, the application initially attempted to use the `gemini-2.5-flash` model. The API returned a 404 error indicating that the model was no longer available to new users.

This was identified during integration testing. The model configuration was changed to `gemini-3.5-flash-lite`, after which answer generation worked.

This was an AI integration failure rather than a verified hallucinated answer. I have documented it accurately rather than presenting it as a factual-answer error.

## 4. Limitations and safeguards

- Generated answers depend on the quality of extracted text and retrieved document chunks.
- Prompt instructions reduce the risk of following malicious instructions inside uploaded documents but do not guarantee complete prompt-injection protection.
- Complex tables and scanned PDFs may not be extracted accurately.
- Answers and citations must be checked against the original document, particularly for important decisions.

## 5. Human verification

I tested the application using PDF documents, checked generated answers against the uploaded content, and verified the displayed source pages. I also tested authentication, document access and saved conversation functionality.