-- Toolbox/database/migrations/ai/02_ai_knowledge_docs.sql
-- Phase B: AI Knowledge Center (Self-Service Upload + Admin HITL Approval Pipeline)

IF OBJECT_ID('dbo.AI_KNOWLEDGE_DOCS', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.AI_KNOWLEDGE_DOCS (
        doc_id              INT IDENTITY(1,1) PRIMARY KEY,
        title               NVARCHAR(255) NOT NULL,
        category            NVARCHAR(80)  NOT NULL CONSTRAINT DF_AI_KDOC_CAT DEFAULT N'GENERAL',
        revision            NVARCHAR(32)  NOT NULL CONSTRAINT DF_AI_KDOC_REV DEFAULT N'Rev.1',
        access_scope        NVARCHAR(32)  NOT NULL CONSTRAINT DF_AI_KDOC_SCOPE DEFAULT N'ALL_STAFF',
        status              NVARCHAR(32)  NOT NULL CONSTRAINT DF_AI_KDOC_STATUS DEFAULT N'PENDING_REVIEW',
        source_key          NVARCHAR(180) NOT NULL,
        file_name           NVARCHAR(255) NOT NULL,
        file_ext            NVARCHAR(16)  NOT NULL,
        file_size_bytes     INT           NOT NULL CONSTRAINT DF_AI_KDOC_SIZE DEFAULT 0,
        file_hash_sha256    VARCHAR(64)   NOT NULL,
        raw_file_path       NVARCHAR(400) NULL,
        extracted_md_path   NVARCHAR(400) NULL,
        extracted_markdown  NVARCHAR(MAX) NULL,
        dlp_warnings_json   NVARCHAR(MAX) NULL,
        chunk_count         INT           NOT NULL CONSTRAINT DF_AI_KDOC_CHUNKS DEFAULT 0,
        uploader_user_id    INT           NULL,
        uploader_name       NVARCHAR(120) NULL,
        reviewer_user_id    INT           NULL,
        reviewer_name       NVARCHAR(120) NULL,
        review_note         NVARCHAR(500) NULL,
        superseded_by_doc_id INT          NULL,
        created_at          DATETIME2     NOT NULL CONSTRAINT DF_AI_KDOC_CREATED DEFAULT SYSDATETIME(),
        reviewed_at         DATETIME2     NULL
    );

    CREATE INDEX IX_AI_KNOWLEDGE_DOCS_STATUS_CREATED
        ON dbo.AI_KNOWLEDGE_DOCS (status, created_at DESC);

    CREATE INDEX IX_AI_KNOWLEDGE_DOCS_HASH
        ON dbo.AI_KNOWLEDGE_DOCS (file_hash_sha256);
END
GO
