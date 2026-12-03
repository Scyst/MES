-- Phase 3.1: ISO 27001 / IATF 16949 Audit Trail Immutability
-- Prevents any UPDATE or DELETE on dbo.SYSTEM_LOGS (Append-Only Ledger)

IF OBJECT_ID('dbo.TR_SYSTEM_LOGS_Immutable', 'TR') IS NOT NULL
    DROP TRIGGER dbo.TR_SYSTEM_LOGS_Immutable;
GO

CREATE TRIGGER dbo.TR_SYSTEM_LOGS_Immutable
ON dbo.SYSTEM_LOGS
AFTER UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (SELECT 1 FROM deleted)
    BEGIN
        RAISERROR('Audit Trail Integrity Violation: dbo.SYSTEM_LOGS is append-only and cannot be modified or deleted (ISO 27001 / IATF 16949).', 16, 1);
        ROLLBACK TRANSACTION;
        RETURN;
    END
END;
GO
