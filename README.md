# DocuMind AI

DocuMind AI is an AI-powered document question-answering application that allows users to upload PDF documents and ask questions about their contents. It uses retrieval-augmented generation (RAG) to generate answers based on relevant document passages, with source document and page references.

The application also supports persistent chat history, allowing users to save, revisit and manage previous conversations.

## Features

### Authentication and User Management
- User signup, login, logout and password reset using Supabase Auth.
- Protected application routes and authenticated backend API requests.
- User-specific access to documents and conversations.

### Document Management
- PDF upload with a 25 MB file-size limit.
- PDF text extraction with page-number tracking.
- Text chunking with overlapping sections for retrieval.
- Document versioning when a user uploads a PDF with the same filename.
- Document deletion across all versions, including associated chunks and embeddings.
- Private document storage with user-scoped access.

### AI-Powered Document Chat
- Gemini embedding generation and vector similarity search.
- AI-generated answers grounded in retrieved document content.
- Source citations containing document names and page numbers.
- Basic prompt-injection mitigation by treating document contents as untrusted evidence.

### Conversation Management
- Create new conversations.
- Automatically save user questions and AI-generated answers.
- Save source citation details along with assistant responses.
- View previous conversations in a chat history sidebar.
- Reopen saved conversations after refreshing the application.
- Delete individual conversations and their associated messages.
- Clear the current chat view without deleting saved conversations.
- User-specific conversation access enforced through Row Level Security (RLS).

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
10. The frontend saves the user's question, AI response and citation details in the conversation database.
11. Previous conversations are retrieved from Supabase and displayed in the chat history sidebar. Users can reopen or delete their conversations.

## Project Structure

```text
documind-ai/
├── client/
│   ├── src/
│   │   ├── app/
│   │   │   ├── dashboard/
│   │   │   ├── forgot-password/
│   │   │   ├── reset-password/
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx
│   │   ├── components/
│   │   │   └── ChatPanel.tsx
│   │   └── lib/
│   │       └── supabase.ts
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

### Document Database
- A `documents` table containing document ownership, version, storage path and processing status.
- A `document_chunks` table containing document ownership, page number, chunk content and a 768-dimensional vector embedding.
- Row Level Security policies restricting document and chunk access to their owners.
- A composite foreign key from `(document_id, user_id)` in `document_chunks` to `(id, user_id)` in `documents`, with `ON DELETE CASCADE`.

### Conversation Database
- A `conversations` table containing conversation ID, user ID, title and timestamps.
- A `messages` table containing message ID, conversation ID, user ID, role, content, citation data and creation timestamp.
- Row Level Security enabled on both tables.
- Policies restricting users to their own conversations and messages.
- A composite foreign key linking messages to conversations using `(conversation_id, user_id)`, with `ON DELETE CASCADE`.

### Storage and Vector Search
- Supabase Auth enabled.
- A private Storage bucket named `user-documents`.
- Storage policies restricting PDF upload, read and deletion to the authenticated user's storage folder.
- The pgvector extension enabled.
- Required vector indexes.
- The `match_document_chunks` PostgreSQL function for similarity-based retrieval.

## Run Locally

### 1. Install frontend dependencies

Open a terminal:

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

### 3. Production Builds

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

## Persistent Chat History

DocuMind AI stores conversations and messages in Supabase PostgreSQL.

Two tables are used:

**conversations**
- `id`: Unique conversation ID.
- `user_id`: Owner of the conversation.
- `title`: Conversation title generated from the first question.
- `created_at`: Conversation creation timestamp.
- `updated_at`: Last activity timestamp.

**messages**
- `id`: Unique message ID.
- `conversation_id`: Associated conversation.
- `user_id`: Owner of the message.
- `role`: Either `user` or `assistant`.
- `content`: Message text.
- `sources`: JSON data containing document citation details.
- `created_at`: Message creation timestamp.

When a user starts a new conversation, a conversation record is created when the first question is submitted. The question and generated answer are stored as separate message records.

When the dashboard is opened, saved conversations are loaded from Supabase. Selecting a conversation retrieves its messages in chronological order.

Deleting a conversation automatically deletes its associated messages through the database cascade constraint.

## Security Considerations

- Backend endpoints require a valid Supabase access token.
- Database operations use a user-scoped Supabase client.
- Document and chunk queries include user ownership restrictions.
- Conversation and message tables use Row Level Security policies.
- Message insertion checks that the associated conversation belongs to the authenticated user.
- Storage is configured as private.
- Uploaded files are checked for PDF MIME type, size and PDF signature.
- Document content is treated as untrusted input in the AI prompt.
- API keys are kept in environment variables.
- No service-role key is exposed to the frontend.

## Design Decisions and Trade-offs

**Chunking:** Text is divided into 1,200-character chunks with 150-character overlap. This keeps passages manageable while preserving some surrounding context.

**Embeddings:** A 768-dimensional Gemini embedding representation is used to support vector similarity search.

**Retrieval:** The current implementation retrieves up to five matching chunks using a similarity threshold of 0.35. This balances context size and relevance, but may need tuning for different document types.

**Versioning:** Matching filenames are treated as document replacements. This is simple to use, but simultaneous uploads with the same filename are not handled transactionally.

**PDF processing:** Text extraction preserves page references, but scanned PDFs require OCR, which is not currently included.

**Chat persistence:** Supabase PostgreSQL is used to store conversations and messages. RLS provides database-level user isolation. This avoids relying only on temporary browser state for conversation history.

**Conversation titles:** The first user question is used as the conversation title, avoiding a separate naming step.

## Limitations and Future Improvements

- Add OCR for scanned PDFs.
- Improve table extraction and layout-aware chunking for complex PDFs.
- Use database transactions or atomic RPC operations for version activation.
- Improve recovery for failures during storage deletion and database deletion.
- Add stronger prompt-injection defenses and output validation.
- Add automated tests for authentication, document ownership, versioning and deletion.
- Tune retrieval thresholds and evaluate answer accuracy on a larger document set.
- Add conversation title editing and message regeneration.
- Add pagination for large conversation histories.
- Improve error recovery when an AI response fails after the user's question has been saved.

## AI Integration Error Identified

During integration, the initially configured Gemini answer-generation model returned a 404 response indicating that it was unavailable to new users.

The issue was identified through the API response. The model configuration was changed to `gemini-3.5-flash-lite`, which was available in the tested environment, and the chat flow was verified afterward.

The embedding model used is `gemini-embedding-001` with 768-dimensional embeddings.

## Current Verification

The following checks were performed during development:

- Frontend production build completed successfully.
- Backend TypeScript build had been verified during development.
- User authentication and protected API access tested.
- PDF upload and document processing tested.
- Chat questions and AI responses tested.
- Page-based citations appeared in chat responses.
- Re-uploading the same filename created a new version and marked the previous version inactive.
- Document deletion and associated chunk cleanup tested.
- Cross-account document privacy tested.
- Conversation creation and automatic saving tested.
- Previous conversations reopened successfully.
- Conversation history persisted after browser refresh.
- Individual conversation deletion tested.
- Git commits created for the application source code and documentation.

## Repository

**GitHub Repository:** https://github.com/nigithaselvan-dev/documind-ai

## Demo

Demo Link: https://drive.google.com/file/d/10HXZpjeGzwJAuvIsp0wBvHfFvIobNUoX/view?usp=drive_link
