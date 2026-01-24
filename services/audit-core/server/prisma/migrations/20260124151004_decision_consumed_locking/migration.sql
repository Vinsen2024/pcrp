/*
  Warnings:

  - The primary key for the `Book` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `actions` on the `ReviewDecision` table. All the data in the column will be lost.
  - You are about to drop the column `decision` on the `ReviewDecision` table. All the data in the column will be lost.
  - You are about to drop the column `isbn` on the `ReviewDecision` table. All the data in the column will be lost.
  - You are about to drop the column `passType` on the `ReviewDecision` table. All the data in the column will be lost.
  - You are about to drop the column `recordId` on the `ReviewDecision` table. All the data in the column will be lost.
  - You are about to drop the column `reviewer` on the `ReviewDecision` table. All the data in the column will be lost.
  - Added the required column `id` to the `Book` table without a default value. This is not possible if the table is not empty.
  - Added the required column `bookId` to the `ReviewDecision` table without a default value. This is not possible if the table is not empty.
  - Added the required column `decidedBy` to the `ReviewDecision` table without a default value. This is not possible if the table is not empty.
  - Added the required column `decisionType` to the `ReviewDecision` table without a default value. This is not possible if the table is not empty.
  - Added the required column `scopeType` to the `ReviewDecision` table without a default value. This is not possible if the table is not empty.
  - Added the required column `status` to the `ReviewDecision` table without a default value. This is not possible if the table is not empty.
  - Added the required column `taskId` to the `ReviewDecision` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updatedAt` to the `ReviewDecision` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "ReviewTask" ADD COLUMN "bookId" INTEGER;
ALTER TABLE "ReviewTask" ADD COLUMN "customerId" INTEGER;

-- CreateTable
CREATE TABLE "Customer" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Book" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "isbn" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "author" TEXT,
    "publisher" TEXT,
    "publishDate" TEXT,
    "binding" TEXT,
    "coverUrl" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Book" ("author", "binding", "coverUrl", "createdAt", "isbn", "publishDate", "publisher", "title") SELECT "author", "binding", "coverUrl", "createdAt", "isbn", "publishDate", "publisher", "title" FROM "Book";
DROP TABLE "Book";
ALTER TABLE "new_Book" RENAME TO "Book";
CREATE UNIQUE INDEX "Book_isbn_key" ON "Book"("isbn");
CREATE TABLE "new_ReviewDecision" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "taskId" INTEGER NOT NULL,
    "bookId" INTEGER NOT NULL,
    "decisionType" TEXT NOT NULL,
    "scopeType" TEXT NOT NULL,
    "scopeCustomerIds" TEXT,
    "actionDetails" TEXT,
    "remark" TEXT,
    "status" TEXT NOT NULL,
    "decidedBy" INTEGER NOT NULL,
    "decidedAt" DATETIME,
    "consumedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_ReviewDecision" ("createdAt", "id", "remark") SELECT "createdAt", "id", "remark" FROM "ReviewDecision";
DROP TABLE "ReviewDecision";
ALTER TABLE "new_ReviewDecision" RENAME TO "ReviewDecision";
CREATE INDEX "ReviewDecision_taskId_idx" ON "ReviewDecision"("taskId");
CREATE INDEX "ReviewDecision_bookId_idx" ON "ReviewDecision"("bookId");
CREATE INDEX "ReviewDecision_status_idx" ON "ReviewDecision"("status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Customer_code_key" ON "Customer"("code");
