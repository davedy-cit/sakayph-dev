// Test file fixtures for document upload tests
// Minimal valid PDF content (base64 encoded)

export const testPdfBase64 = 'JVBERi0xLjQKJcOkw7zDtsO1CjEgMCBvYmoKPDwvVHlwZS9DYXRhbG9nL1BhZ2VzIDIgMCBSPj4KZW5kb2JqCjIgMCBvYmoKPDwvVHlwZS9QYWdlcy9Db3VudCAxL0tpZHMgWzMgMCBSXSA+PgplbmRvYmoKMyAwIG9iago8PC9UeXBlL1BhZ2UvUGFyZW50IDIgMCBSL1Jlc291cmNlcyA8PAovUHJvY1NldCBbL1BERiAvVGV4dF0gPj4vTWVkaWFCb3hbMCAwIDYxMiA3OTJdPj4KZW5kb2JqCjQgMCBvYmoKPDwvVHlwZS9Gb250L1N1YnR5cGUvVHlwZTEvQmFzZUZvbnQvSGVsdmV0aWNhPj4KZW5kb2JqCnhyZWYKMCA1CjAwMDAwMDAwMDAgNjU1MzUgZgowMDAwMDAwMDEwIDAwMDAwIG4KMDAwMDAwMDA3OSAwMDAwMCBuCjAwMDAwMDAxNzMgMDAwMDAgbgowMDAwMDAzMDEgMDAwMDAgbgowMDAwMDAzODAgMDAwMDAgbgowMDAwMDA0NjAgMDAwMDAgbgowMDAwMDA1NDIgMDAwMDAgbgp0cmFpbGVyCjw8L1NpemUgNS9Sb290IDEgMCBSPj4Kc3RhcnR4cmVmCjYyMgolJUVPRgo=';

// Minimal PDF - 1 page, 612x792 points, empty
export function createTestPdf(): Uint8Array {
  return Uint8Array.from(atob(testPdfBase64), c => c.charCodeAt(0));
}

// Create a test File object from base64
export function createTestFile(name: string, type: string = 'application/pdf'): File {
  const content = createTestPdf();
  return new File([content], name, { type });
}

// Specific test files
export const licensePdf = createTestFile('license.pdf');
export const orCrPdf = createTestFile('or_cr.pdf');
export const inspectionPdf = createTestFile('inspection.pdf');
export const largePdf = new File(['x'.repeat(11 * 1024 * 1024)], 'large.pdf', { type: 'application/pdf' }); // 11MB