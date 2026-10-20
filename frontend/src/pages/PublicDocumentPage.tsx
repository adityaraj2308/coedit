import { Globe } from "lucide-react";
import SnapshotView from "../features/history/SnapshotView";
import type { AppModel } from "../hooks/useAppModel";
import { Brand, Empty } from "../ui";

export default function PublicDocumentPage(
  model: Pick<AppModel, "go" | "error" | "publicDoc">,
) {
  const { go, error, publicDoc } = model;

  return (
    <div className="public-page">
      <header>
        <Brand />
        <span>
          <Globe size={15} />
          Shared read-only document
        </span>
        <button className="secondary" onClick={() => go("landing")}>
          Explore CoEdit
        </button>
      </header>
      {error ? (
        <Empty title="This link is unavailable" detail={error} />
      ) : publicDoc ? (
        <article className="document-page">
          <div className="doc-eyebrow">SHARED WITH YOU</div>
          <h1 style={{ textAlign: publicDoc.title_alignment ?? "left" }}>
            {publicDoc.title}
          </h1>
          <SnapshotView snapshot={publicDoc.snapshot} />
        </article>
      ) : (
        <div className="editor-skeleton">
          <i />
          <i />
          <i />
        </div>
      )}
    </div>
  );
}
