/**
 * @typedef {Object} BookRepo
 * @property {(args: { title?: string, author?: string, publisher?: string }) => Promise<string[]>} findIsbnsByBookSearch
 * @property {(args: { isbns: string[] }) => Promise<Array<{ isbn: string, title: string, author: string, publisher: string, publishDate: string|null, binding: string|null, coverUrl: string|null }>>} findBooksByIsbns
 * @property {(args: { isbn: string }) => Promise<{ isbn: string, title: string, author: string, publisher: string, publishDate: string|null, binding: string|null, coverUrl: string|null }|null>} findBookByIsbn
 */

/** @type {BookRepo} */
export const bookRepo = {};
