import { PageHeader } from "@/components/layout";
import { DocumentsPageContent } from "@/features/documents";

export default function DocumentsPage() {
  return (
    <PageHeader
      eyebrow="Knowledge workspace"
      title="Documents"
      lead="Upload PDF files to build your knowledge base. Your documents will be prepared for AI-powered search."
      maxWidth={920}
    >
      <DocumentsPageContent />
    </PageHeader>
  );
}
