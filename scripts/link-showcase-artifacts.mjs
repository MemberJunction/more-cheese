#!/usr/bin/env node
/**
 * link-showcase-artifacts.mjs — links the flagship ICF Research Reports (MJ Docs),
 * Presentations (MJ Slides), and Multi-Tab Workbooks (MJ Sheets) pushed from metadata/artifacts/
 * into the matching ICF Collaboration Spaces (Library tab) and grants MJ: Artifact Permissions
 * so the active presenter, Claire Dubois, and ICF leadership staff can read, edit, and share
 * them immediately across Collaboration Library, Spaces, and Committees.
 *
 * Idempotent: safe to re-run against any More Cheese database (both full Loom builds from
 * scripts/build-demo-db.sh and executive FullStack showcase databases).
 *
 * Usage:
 *   node scripts/link-showcase-artifacts.mjs --mj ../MJ [--presenter you@morecheese.org] [--dry-run]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const SHOWCASE_LINKS = [
  // ── 6 Extensive Research Report Docs (MJ Docs) ────────────────────────────
  {
    artifactId: 'C10F0001-1CF0-4D0C-A001-000000000001',
    versionId: 'C10F0001-1CF0-4D0C-B001-000000000001',
    folder: 'Research Reports',
    spaces: ['Raw-Milk Aging Rule Task Force', 'ICF Global Standards Hub', 'Standards Committee'],
  },
  {
    artifactId: 'C10F0001-1CF0-4D0C-A002-000000000002',
    versionId: 'C10F0001-1CF0-4D0C-B002-000000000002',
    folder: 'Research Reports',
    spaces: ['ICF Executive Board of Directors', 'ICF Staff', 'ICF Global Standards Hub'],
  },
  {
    artifactId: 'C10F0001-1CF0-4D0C-A003-000000000003',
    versionId: 'C10F0001-1CF0-4D0C-B003-000000000003',
    folder: 'Research Reports',
    spaces: ['ICF Europe & Alpine Chapter Portal', 'Finance, Audit & Endowment Committee', 'France Chapter'],
  },
  {
    artifactId: 'C10F0001-1CF0-4D0C-A004-000000000004',
    versionId: 'C10F0001-1CF0-4D0C-B004-000000000004',
    folder: 'Research Reports',
    spaces: ['ICF Cheesemakers Forum', 'Farmstead Producers Circle', 'Wisconsin Chapter'],
  },
  {
    artifactId: 'C10F0001-1CF0-4D0C-A005-000000000005',
    versionId: 'C10F0001-1CF0-4D0C-B005-000000000005',
    folder: 'Research Reports',
    spaces: ['World Cheese Awards Judges Council', 'Awards & Competition Committee', 'Annual Competition 2026'],
  },
  {
    artifactId: 'C10F0001-1CF0-4D0C-A006-000000000006',
    versionId: 'C10F0001-1CF0-4D0C-B006-000000000006',
    folder: 'Research Reports',
    spaces: ['2026 Master Affineur Apprenticeship Cohort', 'Succession & Next-Generation Makers', 'Education Committee'],
  },

  // ── 5 Flagship Presentations (MJ Slides) ──────────────────────────────────
  {
    artifactId: 'C10F0002-1CF0-451D-A001-000000000001',
    versionId: 'C10F0002-1CF0-451D-B001-000000000001',
    folder: 'Executive Presentations',
    spaces: ['ICF Executive Board of Directors', '2027 World Cheese Congress Host Committee', 'ICF Staff'],
  },
  {
    artifactId: 'C10F0002-1CF0-451D-A002-000000000002',
    versionId: 'C10F0002-1CF0-451D-B002-000000000002',
    folder: 'Executive Presentations',
    spaces: ['ICF Executive Board of Directors', 'Finance, Audit & Endowment Committee', 'ICF Staff'],
  },
  {
    artifactId: 'C10F0002-1CF0-451D-A003-000000000003',
    versionId: 'C10F0002-1CF0-451D-B003-000000000003',
    folder: 'Executive Presentations',
    spaces: ['World Cheese Awards Judges Council', '2026 World Cheese Championship Operations', 'Awards & Competition Committee'],
  },
  {
    artifactId: 'C10F0002-1CF0-451D-A004-000000000004',
    versionId: 'C10F0002-1CF0-451D-B004-000000000004',
    folder: 'Executive Presentations',
    spaces: ['Standards Committee', 'Raw-Milk Aging Rule Task Force', 'ICF Global Standards Hub'],
  },
  {
    artifactId: 'C10F0002-1CF0-451D-A005-000000000005',
    versionId: 'C10F0002-1CF0-451D-B005-000000000005',
    folder: 'Executive Presentations',
    spaces: ['ICF Executive Board of Directors', 'Membership & Outreach Committee', 'ICF Staff'],
  },

  // ── 5 Rich Multi-Tab Workbooks (MJ Sheets) ────────────────────────────────
  {
    artifactId: 'C10F0003-1CF0-454E-A001-000000000001',
    versionId: 'C10F0003-1CF0-454E-B001-000000000001',
    folder: 'Analytics & Data Models',
    spaces: ['Finance, Audit & Endowment Committee', 'ICF Executive Board of Directors', 'ICF Staff'],
  },
  {
    artifactId: 'C10F0003-1CF0-454E-A002-000000000002',
    versionId: 'C10F0003-1CF0-454E-B002-000000000002',
    folder: 'Analytics & Data Models',
    spaces: ['ICF Cheesemakers Forum', 'ICF Europe & Alpine Chapter Portal', 'Farmstead Producers Circle'],
  },
  {
    artifactId: 'C10F0003-1CF0-454E-A003-000000000003',
    versionId: 'C10F0003-1CF0-454E-B003-000000000003',
    folder: 'Analytics & Data Models',
    spaces: ['2026 World Cheese Championship Operations', 'World Cheese Awards Judges Council', 'Awards & Competition Committee'],
  },
  {
    artifactId: 'C10F0003-1CF0-454E-A004-000000000004',
    versionId: 'C10F0003-1CF0-454E-B004-000000000004',
    folder: 'Analytics & Data Models',
    spaces: ['Raw-Milk Aging Rule Task Force', 'Standards Committee', 'ICF Global Standards Hub'],
  },
  {
    artifactId: 'C10F0003-1CF0-454E-A005-000000000005',
    versionId: 'C10F0003-1CF0-454E-B005-000000000005',
    folder: 'Analytics & Data Models',
    spaces: ['ICF Executive Board of Directors', 'Membership Team', 'Membership & Outreach Committee'],
  },

  // ── 3 Interactive Architecture, Operations & Lifecycle Diagrams (MJ Diagrams) ──
  {
    artifactId: '57E3A056-60D5-42C7-9EE5-838CCD8FA5F6',
    versionId: 'D237E5EB-CD1A-4A82-B22A-A6F26FE8C5F0',
    folder: 'Executive Presentations',
    spaces: ['2026 World Cheese Championship Operations', 'World Cheese Awards Judges Council', 'Awards & Competition Committee'],
  },
  {
    artifactId: '984DD143-CE48-42D2-ADE6-5A2B37CEC016',
    versionId: '13CA3C74-5A69-496B-9623-1227C1719E52',
    folder: 'Analytics & Data Models',
    spaces: ['ICF Global Standards Hub', 'ICF Staff', 'ICF Executive Board of Directors'],
  },
  {
    artifactId: '53DB4CB3-29EE-4BE8-BDAF-AAC11527454A',
    versionId: '1EE2E9A9-7814-48E3-BB32-02C14CC66325',
    folder: 'Research Reports',
    spaces: ['2026 Master Affineur Apprenticeship Cohort', 'Education Committee', 'Succession & Next-Generation Makers'],
  },
];

const DEFAULT_GRANT_EMAILS = [
  'claire.dubois@morecheese.org',
  'demo.user@morecheese.org',
  'm.ashdown@morecheese.example',
  'd.oyelaran@morecheese.example',
  'i.halloway@morecheese.example',
  'r.castellanos@morecheese.example',
  'w.tsai@morecheese.example',
  'n.rahimi@morecheese.example',
];

function parseArgs(argv) {
  const out = { mj: process.env.MJ_DIR ?? null, dryRun: false, presenters: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--mj') out.mj = argv[++i];
    else if (argv[i] === '--dry-run') out.dryRun = true;
    else if (argv[i] === '--presenter') out.presenters.push(String(argv[++i]).toLowerCase());
    else throw new Error(`unknown argument ${argv[i]}`);
  }
  if (!out.mj) throw new Error('--mj <path to MJ repo> is required (or set MJ_DIR)');
  out.mj = path.resolve(out.mj);
  return out;
}

function deterministicUuid(seed) {
  const hash = crypto.createHash('sha256').update(seed).digest();
  hash[6] = (hash[6] & 0x0f) | 0x40;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.toString('hex').slice(0, 32).toUpperCase();
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const req = createRequire(path.join(opts.mj, 'packages', 'MetadataSync', 'package.json'));
  const mssql = (await import(pathToFileURL(req.resolve('mssql')).href)).default;

  const pool = new mssql.ConnectionPool({
    server: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 1433),
    database: process.env.DB_DATABASE,
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    requestTimeout: 60000,
    options: {
      encrypt: false,
      trustServerCertificate: /^(y|true|1)$/i.test(process.env.DB_TRUST_SERVER_CERTIFICATE ?? 'true'),
      enableArithAbort: true,
    },
  });
  await pool.connect();

  try {
    const entityRows = (
      await pool.request().query(`
        SELECT ID, Name FROM __mj.Entity
        WHERE Name IN ('MJ: Artifacts', 'MJ_BizApps_Collaboration: Space Items')
      `)
    ).recordset;
    const artifactsEntityId = entityRows.find((r) => r.Name === 'MJ: Artifacts')?.ID;
    const spaceItemsEntityId = entityRows.find((r) => r.Name === 'MJ_BizApps_Collaboration: Space Items')?.ID;
    if (!artifactsEntityId || !spaceItemsEntityId) {
      throw new Error('Required entities (MJ: Artifacts / MJ_BizApps_Collaboration: Space Items) not found in database.');
    }

    const openSpaces = (
      await pool.request().query(`
        SELECT ID, Name, OwnerID FROM __mj_BizAppsCollaboration.Space
        WHERE ClosedAt IS NULL
      `)
    ).recordset;
    const spaceByName = new Map(openSpaces.map((s) => [s.Name.toLowerCase(), s]));

    const targetEmails = [...new Set([...DEFAULT_GRANT_EMAILS, ...opts.presenters])];
    const emailListSql = targetEmails.map((e) => `'${e.replace(/'/g, "''")}'`).join(',');
    const matchedUsers = (
      await pool.request().query(`
        SELECT ID, Email FROM __mj.[User]
        WHERE LOWER(Email) IN (${emailListSql}) AND IsActive = 1
      `)
    ).recordset;

    const existingArtifacts = new Set(
      (
        await pool.request().query(`SELECT ID FROM __mj.Artifact`)
      ).recordset.map((r) => String(r.ID).toUpperCase()),
    );

    let spaceItemsCreated = 0;
    let delegatesUpdated = 0;
    let permissionsCreated = 0;

    for (const item of SHOWCASE_LINKS) {
      const artIdUpper = item.artifactId.toUpperCase();
      if (!existingArtifacts.has(artIdUpper)) {
        console.warn(`skip ${artIdUpper}: artifact not present in database (push metadata/artifacts first)`);
        continue;
      }

      const recordId = `ID|${artIdUpper}`;
      let primarySpaceItemId = null;

      // SpaceItem has UQ_SpaceItem_Entity_Record: each artifact belongs to one primary home Space.
      const existingAny = (
        await pool
          .request()
          .input('entityId', mssql.UniqueIdentifier, artifactsEntityId)
          .input('recordId', mssql.NVarChar, recordId)
          .query(`
            SELECT TOP 1 ID FROM __mj_BizAppsCollaboration.SpaceItem
            WHERE EntityID = @entityId AND UPPER(RecordID) = UPPER(@recordId)
          `)
      ).recordset;

      if (existingAny.length > 0) {
        primarySpaceItemId = existingAny[0].ID;
      } else {
        const homeSpace = item.spaces.map((name) => spaceByName.get(name.toLowerCase())).find(Boolean);
        if (homeSpace) {
          const newItemId = deterministicUuid(`mc-showcase-spaceitem:${homeSpace.ID}:${artIdUpper}`);
          primarySpaceItemId = newItemId;
          if (!opts.dryRun) {
            await pool
              .request()
              .input('id', mssql.UniqueIdentifier, newItemId)
              .input('spaceId', mssql.UniqueIdentifier, homeSpace.ID)
              .input('entityId', mssql.UniqueIdentifier, artifactsEntityId)
              .input('recordId', mssql.NVarChar, recordId)
              .input('band', mssql.NVarChar, 'Shared')
              .input('promotedByUserId', mssql.UniqueIdentifier, homeSpace.OwnerID)
              .input('folder', mssql.NVarChar, item.folder)
              .input('versionId', mssql.UniqueIdentifier, item.versionId)
              .query(`
                INSERT INTO __mj_BizAppsCollaboration.SpaceItem
                  (ID, SpaceID, EntityID, RecordID, Band, PromotedAt, PromotedByUserID, Folder, ArtifactVersionID)
                VALUES
                  (@id, @spaceId, @entityId, @recordId, @band, SYSDATETIMEOFFSET(), @promotedByUserId, @folder, @versionId)
              `);
          }
          spaceItemsCreated++;
        }
      }

      if (primarySpaceItemId) {
        const artRow = (
          await pool
            .request()
            .input('artId', mssql.UniqueIdentifier, item.artifactId)
            .query(`SELECT DelegateRecordID FROM __mj.Artifact WHERE ID = @artId`)
        ).recordset[0];
        if (!artRow?.DelegateRecordID) {
          if (!opts.dryRun) {
            await pool
              .request()
              .input('artId', mssql.UniqueIdentifier, item.artifactId)
              .input('delEntityId', mssql.UniqueIdentifier, spaceItemsEntityId)
              .input('delRecordId', mssql.NVarChar, String(primarySpaceItemId).toUpperCase())
              .query(`
                UPDATE __mj.Artifact
                SET DelegateEntityID = @delEntityId, DelegateRecordID = @delRecordId
                WHERE ID = @artId AND DelegateRecordID IS NULL
              `);
          }
          delegatesUpdated++;
        }
      }

      // Grant explicit ArtifactPermission rows so Claire Dubois / presenter / staff can read, edit & share everywhere
      for (const u of matchedUsers) {
        const hasPerm = (
          await pool
            .request()
            .input('artId', mssql.UniqueIdentifier, item.artifactId)
            .input('userId', mssql.UniqueIdentifier, u.ID)
            .query(`
              SELECT ID FROM __mj.ArtifactPermission
              WHERE ArtifactID = @artId AND UserID = @userId
            `)
        ).recordset;
        if (hasPerm.length > 0) continue;

        const permId = deterministicUuid(`mc-showcase-perm:${artIdUpper}:${String(u.ID).toUpperCase()}`);
        if (!opts.dryRun) {
          await pool
            .request()
            .input('id', mssql.UniqueIdentifier, permId)
            .input('artId', mssql.UniqueIdentifier, item.artifactId)
            .input('userId', mssql.UniqueIdentifier, u.ID)
            .query(`
              INSERT INTO __mj.ArtifactPermission
                (ID, ArtifactID, UserID, CanRead, CanEdit, CanDelete, CanShare)
              VALUES
                (@id, @artId, @userId, 1, 1, 0, 1)
            `);
        }
        permissionsCreated++;
      }
    }

    // Also grant CollectionPermission on the 3 curated ICF Library Collections (from metadata/collections/)
    const SHOWCASE_COLLECTION_IDS = [
      'A2B58807-EE2B-4768-BEA9-2416F518753F', // ICF Research Reports
      '62A7D5F8-DA8F-46A9-875B-BF35752F965F', // ICF Executive Presentations
      '87462198-AA9F-41B2-857F-7636576533C8', // ICF Analytics & Data Models
    ];
    let collectionPermsCreated = 0;
    const existingColIds = new Set(
      (
        await pool.request().query(`
          SELECT ID FROM __mj.Collection
          WHERE ID IN (${SHOWCASE_COLLECTION_IDS.map((id) => `'${id}'`).join(', ')})
        `)
      ).recordset.map((r) => String(r.ID).toUpperCase()),
    );
    const systemUserId =
      (
        await pool.request().query(`SELECT TOP 1 ID FROM __mj.[User] WHERE LOWER(Email) = 'not.set@nowhere.com'`)
      ).recordset[0]?.ID ?? null;

    for (const colId of SHOWCASE_COLLECTION_IDS) {
      if (!existingColIds.has(colId)) continue;
      for (const u of matchedUsers) {
        const hasColPerm = (
          await pool
            .request()
            .input('colId', mssql.UniqueIdentifier, colId)
            .input('userId', mssql.UniqueIdentifier, u.ID)
            .query(`
              SELECT ID FROM __mj.CollectionPermission
              WHERE CollectionID = @colId AND UserID = @userId
            `)
        ).recordset;
        if (hasColPerm.length > 0) continue;

        const colPermId = deterministicUuid(`mc-showcase-colperm:${colId}:${String(u.ID).toUpperCase()}`);
        if (!opts.dryRun) {
          await pool
            .request()
            .input('id', mssql.UniqueIdentifier, colPermId)
            .input('colId', mssql.UniqueIdentifier, colId)
            .input('userId', mssql.UniqueIdentifier, u.ID)
            .input('sharedBy', mssql.UniqueIdentifier, systemUserId)
            .query(`
              INSERT INTO __mj.CollectionPermission
                (ID, CollectionID, UserID, CanRead, CanEdit, CanDelete, CanShare, SharedByUserID)
              VALUES
                (@id, @colId, @userId, 1, 1, 0, 1, @sharedBy)
            `);
        }
        collectionPermsCreated++;
      }
    }

    console.log(
      `✓ link-showcase-artifacts${opts.dryRun ? ' (dry-run)' : ''}: ` +
        `${spaceItemsCreated} SpaceItems created, ${delegatesUpdated} artifact delegates wired, ` +
        `${permissionsCreated} ArtifactPermissions and ${collectionPermsCreated} CollectionPermissions granted across ${matchedUsers.length} users.`,
    );
  } finally {
    await pool.close();
  }
}

main().catch((err) => {
  console.error('❌ link-showcase-artifacts failed:', err);
  process.exit(1);
});
