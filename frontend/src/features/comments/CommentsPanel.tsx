import { ArrowUpRight, Check } from "lucide-react";
import { api } from "../../api";
import type { AppModel } from "../../hooks/useAppModel";
import { Avatar, Empty } from "../../ui";
import { ago } from "../../utils/date";

export default function CommentsPanel(
  model: Pick<
    AppModel,
    | "comments"
    | "canComment"
    | "run"
    | "demo"
    | "active"
    | "setComments"
    | "setActiveBlock"
    | "refreshComments"
    | "activeBlock"
    | "members"
    | "notify"
    | "busy"
  >,
) {
  const {
    comments,
    canComment,
    run,
    demo,
    active,
    setComments,
    setActiveBlock,
    refreshComments,
    activeBlock,
    members,
    notify,
    busy,
  } = model;
  if (!active) return null;
  return (
    <>
      <p className="panel-intro">Keep the conversation close to the work.</p>
      <div className="comments-list">
        {comments
          .filter((c) => !c.parent_id)
          .map((c) => (
            <div
              className={`comment-card ${c.resolved ? "resolved" : ""}`}
              key={c.id}
            >
              <header>
                <Avatar name={c.name} />
                <span>
                  <strong>{c.name}</strong>
                  <small>{ago(c.created_at)}</small>
                </span>
                <button
                  className="icon"
                  disabled={!canComment}
                  aria-label={c.resolved ? "Reopen comment" : "Resolve comment"}
                  onClick={() =>
                    void run(async () => {
                      if (!demo)
                        await api(
                          `/documents/${active.id}/comments/${c.id}`,
                          "PATCH",
                          { resolved: !c.resolved },
                        );
                      setComments((cs) =>
                        cs.map((x) =>
                          x.id === c.id ? { ...x, resolved: !c.resolved } : x,
                        ),
                      );
                    })
                  }
                >
                  <Check size={15} />
                </button>
              </header>
              {c.block_id && (
                <button
                  className="comment-anchor"
                  onClick={() => {
                    document
                      .querySelector(`[data-block="${c.block_id}"]`)
                      ?.scrollIntoView({
                        behavior: "smooth",
                        block: "center",
                      });
                    setActiveBlock(c.block_id);
                  }}
                >
                  On this passage <ArrowUpRight size={12} />
                </button>
              )}
              <p>{c.body}</p>
              {comments
                .filter((r) => r.parent_id === c.id)
                .map((r) => (
                  <div className="reply" key={r.id}>
                    <strong>{r.name}</strong>
                    <p>{r.body}</p>
                  </div>
                ))}
              {canComment && (
                <form
                  className="reply-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const body = new FormData(form).get("reply");
                    void run(async () => {
                      if (demo)
                        setComments((cs) => [
                          ...cs,
                          {
                            id: crypto.randomUUID(),
                            name: "Guest",
                            body,
                            parent_id: c.id,
                          },
                        ]);
                      else {
                        await api(`/documents/${active.id}/comments`, "POST", {
                          body,
                          parentId: c.id,
                        });
                        await refreshComments();
                      }
                      form.reset();
                    });
                  }}
                >
                  <input
                    name="reply"
                    placeholder="Reply…"
                    required
                    aria-label="Reply to comment"
                  />
                  <button className="icon" aria-label="Send reply">
                    <ArrowUpRight size={15} />
                  </button>
                </form>
              )}
            </div>
          ))}
        {comments.length === 0 && (
          <Empty
            title="Start a conversation"
            detail="Select a block and leave a thought for your team."
          />
        )}
      </div>
      {canComment && (
        <form
          className="comment-composer"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = new FormData(form);
            const body = String(data.get("comment"));
            void run(async () => {
              if (demo)
                setComments((cs) => [
                  ...cs,
                  {
                    id: crypto.randomUUID(),
                    name: "Guest",
                    body,
                    block_id: activeBlock,
                    created_at: new Date().toISOString(),
                  },
                ]);
              else {
                await api(`/documents/${active.id}/comments`, "POST", {
                  body,
                  blockId: activeBlock || undefined,
                  mentions: members
                    .filter((m) => body.includes("@" + m.email))
                    .map((m) => m.id),
                });
                await refreshComments();
              }
              form.reset();
              notify("Comment added");
            });
          }}
        >
          <span>
            {activeBlock
              ? "Replying to the selected block"
              : "Add a document comment"}
          </span>
          <textarea
            name="comment"
            required
            maxLength={4000}
            rows={3}
            placeholder="Share a thought. @email to mention…"
            aria-label="New comment"
          />
          <button className="primary compact" disabled={busy}>
            Post comment
          </button>
        </form>
      )}
    </>
  );
}
