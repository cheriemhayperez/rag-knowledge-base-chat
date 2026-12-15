import { Spinner } from "@/components/ui";

export default function WorkspaceLoading() {
  return (
    <div className="route-loading">
      <Spinner size="sm" />
      Opening…
    </div>
  );
}
