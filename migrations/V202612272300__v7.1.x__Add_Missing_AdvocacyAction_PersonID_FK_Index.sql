-- =============================================================================
-- MoreCheese: Add missing auto-FK index on morecheese_members.AdvocacyAction.PersonID
--
-- B202607141200__v1.0.0_MoreCheese_Baseline.sql created FK_AdvocacyAction_Person
-- referencing __mj_BizAppsCommon.Person(ID) without the matching nonclustered
-- index expected by MemberJunction CodeGen and IT24.MC4.
-- =============================================================================

IF NOT EXISTS (
    SELECT 1
      FROM sys.indexes
     WHERE name = 'IDX_AUTO_MJ_FKEY_AdvocacyAction_PersonID'
       AND object_id = OBJECT_ID('[morecheese_members].[AdvocacyAction]')
)
BEGIN
    CREATE INDEX [IDX_AUTO_MJ_FKEY_AdvocacyAction_PersonID]
        ON [morecheese_members].[AdvocacyAction] ([PersonID]);
END;
GO
