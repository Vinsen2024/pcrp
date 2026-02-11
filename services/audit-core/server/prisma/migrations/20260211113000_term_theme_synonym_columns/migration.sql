-- Ensure TERM/THEME lexical-extension columns exist for both tenant and platform libraries.
ALTER TABLE "SensitiveLibraryTerm" ADD COLUMN "aliasesJson" TEXT;
ALTER TABLE "SensitiveLibraryTerm" ADD COLUMN "variantsJson" TEXT;
ALTER TABLE "SensitiveLibraryTerm" ADD COLUMN "synonymsJson" TEXT;

ALTER TABLE "PlatformSensitiveLibraryTerm" ADD COLUMN "aliasesJson" TEXT;
ALTER TABLE "PlatformSensitiveLibraryTerm" ADD COLUMN "variantsJson" TEXT;
ALTER TABLE "PlatformSensitiveLibraryTerm" ADD COLUMN "synonymsJson" TEXT;

ALTER TABLE "SensitiveTheme" ADD COLUMN "aliasesJson" TEXT;
ALTER TABLE "SensitiveTheme" ADD COLUMN "variantsJson" TEXT;
ALTER TABLE "SensitiveTheme" ADD COLUMN "synonymsJson" TEXT;

ALTER TABLE "PlatformSensitiveTheme" ADD COLUMN "aliasesJson" TEXT;
ALTER TABLE "PlatformSensitiveTheme" ADD COLUMN "variantsJson" TEXT;
ALTER TABLE "PlatformSensitiveTheme" ADD COLUMN "synonymsJson" TEXT;
