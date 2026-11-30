// Approval records reference document tables with different character sets
// and collations in older databases.
export const approvalText = (expression: string) =>
  `CONVERT(${expression} USING utf8mb4) COLLATE utf8mb4_unicode_ci`;
