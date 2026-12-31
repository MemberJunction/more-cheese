#!/usr/bin/env node
/**
 * seed-media-studio-assets.mjs — stages the pre-rendered ICF Media Studio assets
 * (`data/media-studio/*`) into local MJStorage (`${STORAGE_LOCAL_ROOT || ~/.memberjunction/storage}/media-studio/icf/`)
 * and idempotently upserts the Local File System storage account, read permissions,
 * `MJ: Files`, `MJ: Artifact Renditions`, `MJ: File Entity Record Links`, `MJ: Artifact Versions`,
 * and `MJ: Artifact Version Attributes` so all 3 flagship ICF Media Productions
 * (Image, Video, Audio) display and play immediately with zero external CDN dependencies.
 *
 * Usage:
 *   node scripts/seed-media-studio-assets.mjs --mj ../MJ [--storage-root ~/.memberjunction/storage] [--dry-run]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(REPO_ROOT, 'data', 'media-studio');
const ARTIFACTS_MEDIA_DIR = path.join(REPO_ROOT, 'metadata', 'artifacts', 'media');

const LOCAL_FS_PROVIDER_ID = 'BCC08E0E-F0A8-4703-A9C4-1F2A040786A2';
const LOCAL_FS_CREDENTIAL_ID = 'E84C29F1-4D83-4C5E-9A1B-1CF000000001';
const LOCAL_FS_ACCOUNT_ID = '3C95D611-6F86-4941-B1CD-B9E2CBE1EFC6';
const CLOUD_STORAGE_CATEGORY_ID = '74CA7239-0609-44D6-BB55-0E512B89331E';
const ICF_BRAND_KIT_ID = 'C10F0005-1CF0-4B1D-B001-000000000001';

const IMG_VERSION_ID = 'C10F0004-1CF0-4E1A-B001-000000000001';
const VID_VERSION_ID = 'C10F0004-1CF0-4E1A-B002-000000000002';
const AUD_VERSION_ID = 'C10F0004-1CF0-4E1A-B003-000000000003';

const MEDIA_FILES = [
  {
    id: '5B097D64-5B5C-4758-930C-E888A2F535A3',
    fileName: 'icf-summit-poster-var-a.png',
    contentType: 'image/png',
    description: 'ICF 2026 Madison Summit Hero Poster — Variant A (Warm Cellar Draft)',
  },
  {
    id: 'A4C666DF-1C1A-4A0F-AEEC-D7A4A9DD7809',
    fileName: 'icf-summit-poster-var-b.png',
    contentType: 'image/png',
    description: 'ICF 2026 Madison Summit Hero Poster — Variant B (Heritage Navy Editorial Final)',
  },
  {
    id: '56485BDF-9543-41BE-88D4-25066FE14E3A',
    fileName: 'icf-summit-poster-var-c.png',
    contentType: 'image/png',
    description: 'ICF 2026 Madison Summit Hero Poster — Variant C (Daylight Parchment Print)',
  },
  {
    id: '60A2B050-E570-450A-9CCB-EA0E86363BF3',
    fileName: 'icf-q4-artisan-export-outlook-16x9.mp4',
    contentType: 'video/mp4',
    description: 'ICF Q4 Artisan Export Outlook — 16:9 720p H.264/AAC executive motion briefing',
  },
  {
    id: '94256A25-9821-44F2-A687-6BD04804649E',
    fileName: 'icf-q4-artisan-export-outlook-poster.png',
    contentType: 'image/png',
    description: 'ICF Q4 Artisan Export Outlook — 16:9 poster still frame',
  },
  {
    id: '72F6D2C0-FB30-419A-82C6-FC0E1C0775E8',
    fileName: 'icf-q4-artisan-export-outlook.vtt',
    contentType: 'text/vtt',
    description: 'ICF Q4 Artisan Export Outlook — synced WebVTT captions',
  },
  {
    id: '6167C69D-AC27-4161-A1E2-30D1C58BF63B',
    fileName: 'icf-weekly-cooperative-briefing.mp3',
    contentType: 'audio/mpeg',
    description: 'ICF Weekly Market & Cooperative Briefing — Episode 48 (-16 LUFS MP3)',
  },
  {
    id: '7BDCD7BE-2FD2-4B90-BC53-809A5FD216C5',
    fileName: 'icf-weekly-cooperative-briefing-peaks.json',
    contentType: 'application/json',
    description: 'ICF Weekly Market & Cooperative Briefing — 160-bar normalized waveform peaks',
  },
  {
    id: 'BBF8BADF-E149-46F8-A400-7943450D9498',
    fileName: 'icf-weekly-cooperative-briefing.vtt',
    contentType: 'text/vtt',
    description: 'ICF Weekly Market & Cooperative Briefing — synced multi-speaker WebVTT captions',
  },
];

const RENDITIONS = [
  {
    id: 'BA4AB67C-0FF3-4211-AC27-6B0418592DD0',
    sourceArtifactVersionId: IMG_VERSION_ID,
    recipeKey: 'image:var-01:16x9:png',
    fileId: '5B097D64-5B5C-4758-930C-E888A2F535A3',
    fileName: 'icf-summit-poster-var-a.png',
    mediaKind: 'Image',
    format: 'png',
    width: 1280,
    height: 720,
    durationSeconds: null,
  },
  {
    id: 'AA630BEA-779C-4D23-BA78-739F5F1D5313',
    sourceArtifactVersionId: IMG_VERSION_ID,
    recipeKey: 'image:var-02:16x9:png',
    fileId: 'A4C666DF-1C1A-4A0F-AEEC-D7A4A9DD7809',
    fileName: 'icf-summit-poster-var-b.png',
    mediaKind: 'Image',
    format: 'png',
    width: 1280,
    height: 720,
    durationSeconds: null,
  },
  {
    id: 'DFF21C59-CBF3-47BD-9BB6-0B82416FEF7E',
    sourceArtifactVersionId: IMG_VERSION_ID,
    recipeKey: 'image:var-03:16x9:png',
    fileId: '56485BDF-9543-41BE-88D4-25066FE14E3A',
    fileName: 'icf-summit-poster-var-c.png',
    mediaKind: 'Image',
    format: 'png',
    width: 1280,
    height: 720,
    durationSeconds: null,
  },
  {
    id: '43954535-0FDD-465C-A90E-D678E0B5A444',
    sourceArtifactVersionId: VID_VERSION_ID,
    recipeKey: 'video:16x9:mp4',
    fileId: '60A2B050-E570-450A-9CCB-EA0E86363BF3',
    fileName: 'icf-q4-artisan-export-outlook-16x9.mp4',
    mediaKind: 'Video',
    format: 'mp4',
    width: 1280,
    height: 720,
    durationSeconds: 31.27,
  },
  {
    id: 'D986945E-B3D3-42B2-A332-4D01BA9A05B6',
    sourceArtifactVersionId: AUD_VERSION_ID,
    recipeKey: 'audio:briefing:mp3',
    fileId: '6167C69D-AC27-4161-A1E2-30D1C58BF63B',
    fileName: 'icf-weekly-cooperative-briefing.mp3',
    mediaKind: 'Audio',
    format: 'mp3',
    width: null,
    height: null,
    durationSeconds: 47.96,
  },
];

const SIDECAR_LINKS = [
  {
    id: '7B9AA155-90EE-4805-B636-1B70D624F8E3',
    fileId: '94256A25-9821-44F2-A687-6BD04804649E',
    renditionId: '43954535-0FDD-465C-A90E-D678E0B5A444',
  },
  {
    id: '2E40FBAC-FA10-4140-9478-862881195B6F',
    fileId: '72F6D2C0-FB30-419A-82C6-FC0E1C0775E8',
    renditionId: '43954535-0FDD-465C-A90E-D678E0B5A444',
  },
  {
    id: '8F2423C0-6E20-478C-91FD-502D3FA5EBC9',
    fileId: '7BDCD7BE-2FD2-4B90-BC53-809A5FD216C5',
    renditionId: 'D986945E-B3D3-42B2-A332-4D01BA9A05B6',
  },
  {
    id: 'FB57DF84-FB18-4365-B451-B4A70F44A708',
    fileId: 'BBF8BADF-E149-46F8-A400-7943450D9498',
    renditionId: 'D986945E-B3D3-42B2-A332-4D01BA9A05B6',
  },
];

const VERSION_SPEC_FILES = [
  {
    versionId: IMG_VERSION_ID,
    specFile: 'icf-2026-madison-summit-hero-poster.json',
    attributes: [
      { name: 'mediaKind', type: 'String', value: 'image', standardProperty: null },
      { name: 'status', type: 'String', value: 'Rendered', standardProperty: null },
      { name: 'posterFileID', type: 'String', value: 'A4C666DF-1C1A-4A0F-AEEC-D7A4A9DD7809', standardProperty: null },
      { name: 'brandKitID', type: 'String', value: ICF_BRAND_KIT_ID, standardProperty: null },
      { name: 'formats', type: 'String', value: '["16:9"]', standardProperty: null },
      { name: 'title', type: 'String', value: 'ICF 2026 Madison Summit Hero Poster', standardProperty: 'name' },
    ],
  },
  {
    versionId: VID_VERSION_ID,
    specFile: 'icf-q4-artisan-export-outlook.json',
    attributes: [
      { name: 'mediaKind', type: 'String', value: 'video', standardProperty: null },
      { name: 'status', type: 'String', value: 'Rendered', standardProperty: null },
      { name: 'archetype', type: 'String', value: 'Executive Data Briefing', standardProperty: null },
      { name: 'posterFileID', type: 'String', value: '94256A25-9821-44F2-A687-6BD04804649E', standardProperty: null },
      { name: 'brandKitID', type: 'String', value: ICF_BRAND_KIT_ID, standardProperty: null },
      { name: 'durationSeconds', type: 'Number', value: '31', standardProperty: null },
      { name: 'formats', type: 'String', value: '["16:9"]', standardProperty: null },
      { name: 'title', type: 'String', value: 'ICF Q4 Artisan Export Outlook', standardProperty: 'name' },
    ],
  },
  {
    versionId: AUD_VERSION_ID,
    specFile: 'icf-weekly-cooperative-briefing.json',
    attributes: [
      { name: 'mediaKind', type: 'String', value: 'audio', standardProperty: null },
      { name: 'status', type: 'String', value: 'Rendered', standardProperty: null },
      { name: 'brandKitID', type: 'String', value: ICF_BRAND_KIT_ID, standardProperty: null },
      { name: 'durationSeconds', type: 'Number', value: '39', standardProperty: null },
      { name: 'title', type: 'String', value: 'ICF Weekly Market & Cooperative Briefing', standardProperty: 'name' },
    ],
  },
];

function parseArgs(argv) {
  const out = {
    mj: process.env.MJ_DIR ?? null,
    storageRoot: process.env.STORAGE_LOCAL_ROOT || path.join(os.homedir(), '.memberjunction', 'storage'),
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--mj') out.mj = argv[++i];
    else if (argv[i] === '--storage-root') out.storageRoot = argv[++i];
    else if (argv[i] === '--dry-run') out.dryRun = true;
    else throw new Error(`unknown argument ${argv[i]}`);
  }
  if (!out.mj) throw new Error('--mj <path to MJ repo> is required (or set MJ_DIR)');
  out.mj = path.resolve(out.mj);
  out.storageRoot = path.resolve(out.storageRoot);
  return out;
}

function loadEnvFallback(mjDir) {
  if (process.env.DB_DATABASE && process.env.DB_USERNAME && process.env.DB_PASSWORD) {
    return;
  }
  const envPath = path.join(mjDir, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || process.env[m[1]]) continue;
    let val = m[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    process.env[m[1]] = val;
  }
}

function deterministicUuid(seed) {
  const hash = crypto.createHash('sha256').update(seed).digest();
  hash[6] = (hash[6] & 0x0f) | 0x40;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.toString('hex').slice(0, 32).toUpperCase();
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function stageFilesToStorageRoot(storageRoot, dryRun) {
  const targetDir = path.join(storageRoot, 'media-studio', 'icf');
  if (!dryRun) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  let staged = 0;
  for (const entry of MEDIA_FILES) {
    const src = path.join(DATA_DIR, entry.fileName);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing pre-rendered media asset: ${src}`);
    }
    const dst = path.join(targetDir, entry.fileName);
    if (!dryRun) {
      fs.copyFileSync(src, dst);
    }
    staged++;
  }
  return { targetDir, staged };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  loadEnvFallback(opts.mj);

  const { targetDir, staged } = stageFilesToStorageRoot(opts.storageRoot, opts.dryRun);
  console.log(`${opts.dryRun ? '[dry-run] would stage' : 'staged'} ${staged} ICF media files -> ${targetDir}`);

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
    // 1. Ensure Local File System provider is active with rootPath Configuration
    const providerConfigJson = JSON.stringify({ rootPath: opts.storageRoot });
    if (!opts.dryRun) {
      await pool
        .request()
        .input('providerId', mssql.UniqueIdentifier, LOCAL_FS_PROVIDER_ID)
        .input('config', mssql.NVarChar, providerConfigJson)
        .query(`
          UPDATE __mj.FileStorageProvider
          SET IsActive = 1,
              Configuration = CASE WHEN Configuration IS NULL OR LTRIM(RTRIM(Configuration)) = '' THEN @config ELSE Configuration END
          WHERE ID = @providerId
        `);
    }

    // 2. Ensure Local File System credential + account + role Read permissions
    const credTypeRes = await pool.request().query(`
      SELECT TOP 1 ID FROM __mj.CredentialType
      ORDER BY CASE WHEN Name = 'API Key with Endpoint' THEN 0 ELSE 1 END, Name
    `);
    const credentialTypeId = credTypeRes.recordset[0]?.ID;
    if (!credentialTypeId) {
      throw new Error('No CredentialType rows found in __mj.CredentialType.');
    }

    if (!opts.dryRun) {
      await pool
        .request()
        .input('credId', mssql.UniqueIdentifier, LOCAL_FS_CREDENTIAL_ID)
        .input('typeId', mssql.UniqueIdentifier, credentialTypeId)
        .input('catId', mssql.UniqueIdentifier, CLOUD_STORAGE_CATEGORY_ID)
        .input('valuesJson', mssql.NVarChar, providerConfigJson)
        .query(`
          IF EXISTS (SELECT 1 FROM __mj.Credential WHERE ID = @credId)
            UPDATE __mj.Credential SET [Values] = @valuesJson, IsActive = 1 WHERE ID = @credId;
          ELSE
            INSERT INTO __mj.Credential (ID, Name, Description, CredentialTypeID, CategoryID, [Values], IsActive)
            VALUES (@credId, 'ICF Local Media Storage Root', 'Local file system storage root for ICF Media Studio assets.', @typeId, @catId, @valuesJson, 1);
        `);

      await pool
        .request()
        .input('acctId', mssql.UniqueIdentifier, LOCAL_FS_ACCOUNT_ID)
        .input('providerId', mssql.UniqueIdentifier, LOCAL_FS_PROVIDER_ID)
        .input('credId', mssql.UniqueIdentifier, LOCAL_FS_CREDENTIAL_ID)
        .query(`
          IF NOT EXISTS (SELECT 1 FROM __mj.FileStorageAccount WHERE ID = @acctId)
            INSERT INTO __mj.FileStorageAccount (ID, Name, Description, ProviderID, CredentialID, IncludeInGlobalSearch)
            VALUES (@acctId, 'ICF Local Media Storage', 'Pre-rendered local storage account for ICF Media Studio showcase assets.', @providerId, @credId, 0);
        `);

      const roles = (
        await pool.request().query(`SELECT ID, Name FROM __mj.Role WHERE Name IN ('UI', 'Developer', 'Administrator')`)
      ).recordset;
      for (const role of roles) {
        const permId = deterministicUuid(`icf-media-storage-perm:${LOCAL_FS_ACCOUNT_ID}:${String(role.ID).toUpperCase()}`);
        await pool
          .request()
          .input('permId', mssql.UniqueIdentifier, permId)
          .input('acctId', mssql.UniqueIdentifier, LOCAL_FS_ACCOUNT_ID)
          .input('roleId', mssql.UniqueIdentifier, role.ID)
          .query(`
            IF NOT EXISTS (
              SELECT 1 FROM __mj.FileStorageAccountPermission
              WHERE FileStorageAccountID = @acctId AND RoleID = @roleId
            )
              INSERT INTO __mj.FileStorageAccountPermission
                (ID, FileStorageAccountID, Type, RoleID, CanRead, CanWrite)
              VALUES (@permId, @acctId, 'Role', @roleId, 1, 0);
          `);
      }
    }

    // 3. Upsert all 9 MJ: Files rows
    for (const file of MEDIA_FILES) {
      const providerKey = `media-studio/icf/${file.fileName}`;
      if (!opts.dryRun) {
        await pool
          .request()
          .input('id', mssql.UniqueIdentifier, file.id)
          .input('name', mssql.NVarChar, file.fileName)
          .input('desc', mssql.NVarChar, file.description)
          .input('providerId', mssql.UniqueIdentifier, LOCAL_FS_PROVIDER_ID)
          .input('contentType', mssql.NVarChar, file.contentType)
          .input('providerKey', mssql.NVarChar, providerKey)
          .query(`
            IF EXISTS (SELECT 1 FROM __mj.[File] WHERE ID = @id)
              UPDATE __mj.[File]
              SET Name = @name, Description = @desc, ProviderID = @providerId,
                  ContentType = @contentType, ProviderKey = @providerKey, Status = 'Uploaded'
              WHERE ID = @id;
            ELSE
              INSERT INTO __mj.[File] (ID, Name, Description, ProviderID, ContentType, ProviderKey, Status)
              VALUES (@id, @name, @desc, @providerId, @contentType, @providerKey, 'Uploaded');
          `);
      }
    }

    // 4. Resolve owner user & MJ: Artifact Renditions entity ID
    const ownerRes = await pool.request().query(`
      SELECT TOP 1 a.UserID
      FROM __mj.Artifact a
      WHERE a.ID IN (
        'C10F0004-1CF0-4E1A-A001-000000000001',
        'C10F0004-1CF0-4E1A-A002-000000000002',
        'C10F0004-1CF0-4E1A-A003-000000000003'
      )
    `);
    let requestedByUserId = ownerRes.recordset[0]?.UserID;
    if (!requestedByUserId) {
      const fallbackUser = await pool.request().query(`SELECT TOP 1 ID FROM __mj.[User] WHERE IsActive = 1 ORDER BY __mj_CreatedAt`);
      requestedByUserId = fallbackUser.recordset[0]?.ID;
    }
    const renditionEntityRes = await pool.request().query(`
      SELECT ID FROM __mj.Entity WHERE Name = 'MJ: Artifact Renditions'
    `);
    const renditionEntityId = renditionEntityRes.recordset[0]?.ID;
    if (!renditionEntityId) {
      throw new Error('MJ: Artifact Renditions entity not found in __mj.Entity.');
    }

    // 5. Upsert the 5 MJ: Artifact Renditions rows (only if source ArtifactVersion exists)
    const existingVersions = new Set(
      (
        await pool.request().query(`
          SELECT ID FROM __mj.ArtifactVersion
          WHERE ID IN ('${IMG_VERSION_ID}', '${VID_VERSION_ID}', '${AUD_VERSION_ID}')
        `)
      ).recordset.map((r) => String(r.ID).toUpperCase()),
    );

    let renditionsUpserted = 0;
    for (const r of RENDITIONS) {
      if (!existingVersions.has(r.sourceArtifactVersionId.toUpperCase())) {
        console.warn(`skip rendition ${r.id}: ArtifactVersion ${r.sourceArtifactVersionId} not present yet`);
        continue;
      }
      const assetPath = path.join(DATA_DIR, r.fileName);
      const sizeBytes = fs.statSync(assetPath).size;
      const inputDigest = sha256File(assetPath);
      if (!opts.dryRun) {
        await pool
          .request()
          .input('id', mssql.UniqueIdentifier, r.id)
          .input('srcVerId', mssql.UniqueIdentifier, r.sourceArtifactVersionId)
          .input('recipeKey', mssql.NVarChar, r.recipeKey)
          .input('inputDigest', mssql.NVarChar, inputDigest)
          .input('fileId', mssql.UniqueIdentifier, r.fileId)
          .input('mediaKind', mssql.NVarChar, r.mediaKind)
          .input('format', mssql.NVarChar, r.format)
          .input('width', mssql.Int, r.width)
          .input('height', mssql.Int, r.height)
          .input('duration', mssql.Decimal(10, 2), r.durationSeconds)
          .input('sizeBytes', mssql.BigInt, sizeBytes)
          .input('userId', mssql.UniqueIdentifier, requestedByUserId)
          .query(`
            IF EXISTS (SELECT 1 FROM __mj.ArtifactRendition WHERE ID = @id)
              UPDATE __mj.ArtifactRendition
              SET FileID = @fileId, InputDigest = @inputDigest, Status = 'Ready',
                  MediaKind = @mediaKind, Format = @format, Width = @width, Height = @height,
                  DurationSeconds = @duration, SizeBytes = @sizeBytes,
                  ContainsRestrictedData = 0, CompletedAt = SYSDATETIMEOFFSET()
              WHERE ID = @id;
            ELSE
              INSERT INTO __mj.ArtifactRendition
                (ID, SourceArtifactVersionID, RecipeKey, InputDigest, FileID, Status, MediaKind,
                 Format, Width, Height, DurationSeconds, SizeBytes, RequestedByUserID,
                 ContainsRestrictedData, StartedAt, CompletedAt)
              VALUES
                (@id, @srcVerId, @recipeKey, @inputDigest, @fileId, 'Ready', @mediaKind,
                 @format, @width, @height, @duration, @sizeBytes, @userId,
                 0, SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET());
          `);
      }
      renditionsUpserted++;
    }

    // 6. Upsert 4 MJ: File Entity Record Links for sidecars (poster, .vtt, peaks.json)
    let linksUpserted = 0;
    for (const link of SIDECAR_LINKS) {
      if (!opts.dryRun) {
        await pool
          .request()
          .input('id', mssql.UniqueIdentifier, link.id)
          .input('fileId', mssql.UniqueIdentifier, link.fileId)
          .input('entityId', mssql.UniqueIdentifier, renditionEntityId)
          .input('recordId', mssql.NVarChar, link.renditionId)
          .query(`
            IF NOT EXISTS (SELECT 1 FROM __mj.FileEntityRecordLink WHERE ID = @id)
              INSERT INTO __mj.FileEntityRecordLink (ID, FileID, EntityID, RecordID)
              VALUES (@id, @fileId, @entityId, @recordId);
          `);
      }
      linksUpserted++;
    }

    // 7. Update the 3 ICF Artifact Versions with the wired spec JSON + upsert ArtifactVersionAttributes
    let versionsUpdated = 0;
    let attrsUpserted = 0;
    for (const entry of VERSION_SPEC_FILES) {
      if (!existingVersions.has(entry.versionId.toUpperCase())) continue;
      const specPath = path.join(ARTIFACTS_MEDIA_DIR, entry.specFile);
      const rawJson = fs.readFileSync(specPath, 'utf8');
      const contentHash = crypto.createHash('sha256').update(rawJson, 'utf8').digest('hex');
      const contentBytes = Buffer.byteLength(rawJson, 'utf8');

      if (!opts.dryRun) {
        await pool
          .request()
          .input('verId', mssql.UniqueIdentifier, entry.versionId)
          .input('content', mssql.NVarChar, rawJson)
          .input('hash', mssql.NVarChar, contentHash)
          .input('sizeBytes', mssql.BigInt, contentBytes)
          .query(`
            UPDATE __mj.ArtifactVersion
            SET Content = @content, ContentHash = @hash, ContentSizeBytes = @sizeBytes
            WHERE ID = @verId;
          `);
      }
      versionsUpdated++;

      for (const attr of entry.attributes) {
        const attrId = deterministicUuid(`icf-media-attr:${entry.versionId}:${attr.name}`);
        if (!opts.dryRun) {
          await pool
            .request()
            .input('id', mssql.UniqueIdentifier, attrId)
            .input('verId', mssql.UniqueIdentifier, entry.versionId)
            .input('name', mssql.NVarChar, attr.name)
            .input('type', mssql.NVarChar, attr.type)
            .input('value', mssql.NVarChar, attr.value)
            .input('stdProp', mssql.NVarChar, attr.standardProperty)
            .query(`
              IF EXISTS (SELECT 1 FROM __mj.ArtifactVersionAttribute WHERE ArtifactVersionID = @verId AND Name = @name)
                UPDATE __mj.ArtifactVersionAttribute SET Value = @value, Type = @type, StandardProperty = @stdProp
                WHERE ArtifactVersionID = @verId AND Name = @name;
              ELSE
                INSERT INTO __mj.ArtifactVersionAttribute (ID, ArtifactVersionID, Name, Type, Value, StandardProperty)
                VALUES (@id, @verId, @name, @type, @value, @stdProp);
            `);
        }
        attrsUpserted++;
      }
    }

    console.log(
      `seed-media-studio-assets done: files=${MEDIA_FILES.length}, renditions=${renditionsUpserted}, sidecarLinks=${linksUpserted}, versionsUpdated=${versionsUpdated}, attributes=${attrsUpserted}`,
    );
  } finally {
    await pool.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
