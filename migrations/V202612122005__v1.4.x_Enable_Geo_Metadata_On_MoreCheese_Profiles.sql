-- =============================================================================
-- MoreCheese: Enable Geo Metadata on Member & Organization Profiles (v1.4.x)
--
-- MoreCheese: Organization Profiles (morecheese_members.OrganizationProfile)
-- and MoreCheese: Member Profiles (morecheese_members.MemberProfile) both carry
-- populated native Latitude / Longitude coordinates and full postal address
-- columns on every row, but their Entity / EntityField metadata shipped with
-- SupportsGeoCoding = 0 and ExtendedType = NULL.
--
-- Because MapViewType.IsAvailableFor() checks EntityHasMapCoordinates(entity),
-- saved Map views on these entities (such as "Organizations — Dissolved or
-- Acquired since 2023") silently fell back to Grid.
--
-- Enable SupportsGeoCoding and tag the native geo columns with their canonical
-- Geo* ExtendedTypes (disabling AutoUpdate* flags so CodeGen preserves them).
-- Because both tables have native GeoLatitude / GeoLongitude columns,
-- HasNativeLatLngFields() is true and vwMemberProfiles / vwOrganizationProfiles
-- do not require a RecordGeoCode JOIN.
-- =============================================================================

UPDATE [${mjSchema}].[Entity]
SET [SupportsGeoCoding] = 1,
    [AutoUpdateSupportsGeoCoding] = 0
WHERE [SchemaName] = N'${flyway:defaultSchema}'
  AND [BaseTable] IN (N'OrganizationProfile', N'MemberProfile');
GO

UPDATE ef
SET ef.[ExtendedType] = CASE ef.[Name]
        WHEN N'Latitude'     THEN N'GeoLatitude'
        WHEN N'Longitude'    THEN N'GeoLongitude'
        WHEN N'AddressLine1' THEN N'GeoAddress'
        WHEN N'AddressLine2' THEN N'GeoAddress'
        WHEN N'City'         THEN N'GeoCity'
        WHEN N'State'        THEN N'GeoStateProvince'
        WHEN N'Country'      THEN N'GeoCountry'
        WHEN N'PostalCode'   THEN N'GeoPostalCode'
    END,
    ef.[AutoUpdateExtendedType] = 0
FROM [${mjSchema}].[EntityField] ef
INNER JOIN [${mjSchema}].[Entity] e ON e.[ID] = ef.[EntityID]
WHERE e.[SchemaName] = N'${flyway:defaultSchema}'
  AND e.[BaseTable] IN (N'OrganizationProfile', N'MemberProfile')
  AND ef.[Name] IN (
      N'Latitude',
      N'Longitude',
      N'AddressLine1',
      N'AddressLine2',
      N'City',
      N'State',
      N'Country',
      N'PostalCode'
  );
GO
