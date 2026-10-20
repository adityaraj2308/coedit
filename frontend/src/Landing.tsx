import {
  ArrowUpRight,
  Check,
  Command,
  GitMerge,
  Globe,
  Layers,
  Lock,
  WifiOff,
} from "lucide-react";
import { useState } from "react";
import { CRDTDocument, Replica, ROOT } from "./crdt";
import { Avatar, Brand } from "./ui";
export default function Landing({
  onAuth,
  onDemo,
}: {
  onAuth: () => void;
  onDemo: () => void;
}) {
  const [merged, setMerged] = useState(false);
  const [left, setLeft] = useState("Modern distributed systems are useful.");
  const [right, setRight] = useState("Distributed systems are very useful.");
  const [result, setResult] = useState("");
  function merge() {
    const seed = new Replica("seed"),
      block = seed.insertBlock(ROOT),
      ops = [block, ...seed.edit(block.id, "Distributed systems are useful.")],
      a = new Replica("A", new CRDTDocument().applyAll(ops)),
      b = new Replica("B", new CRDTDocument().applyAll(ops));
    const aa = a.edit(block.id, left),
      bb = b.edit(block.id, right);
    a.doc.applyAll(bb);
    b.doc.applyAll(aa);
    setResult(a.doc.text(block.id));
    setMerged(true);
  }
  return (
    <div className="landing">
      <nav className="landing-nav">
        <Brand />
        <div>
          <a href="#why">Why CoEdit</a>
          <a href="#under-the-hood">Under the hood</a>
          <button className="text-button" onClick={onAuth}>
            Log in
          </button>
          <button className="primary" onClick={onAuth}>
            Start writing
          </button>
        </div>
      </nav>
      <main>
        <section className="hero">
          <div className="eyebrow">
            <span className="little-line" /> IDEAS MOVE BETTER TOGETHER
          </div>
          <h1>
            Write together.
            <br />
            <span>Stay in sync.</span>
          </h1>
          <p>
            A quieter space for your team’s best thinking.
            <br />
            Write freely, work together, and pick up right where you left off.
          </p>
          <div className="hero-actions">
            <button className="primary large" onClick={onAuth}>
              Make room for your ideas
            </button>
            <button className="secondary large" onClick={onDemo}>
              Explore the live editor <ArrowUpRight size={16} />
            </button>
          </div>
          <div className="hero-note">
            <Check size={14} /> Your edits stay yours. Even offline.
          </div>
        </section>
        <section className="product-preview" aria-label="Editor preview">
          <div className="preview-rail">
            <Brand />
            <p>ENGINEERING</p>
            <span>⌂ &nbsp; Overview</span>
            <span>☆ &nbsp; Favorites</span>
            <hr />
            <p>TEAM DOCUMENTS</p>
            <span className="selected">▤ &nbsp; Distributed systems</span>
            <span>▤ &nbsp; Product principles</span>
            <span>▤ &nbsp; Our next chapter</span>
            <div className="preview-user">
              <Avatar name="Aditya" /> Aditya’s workspace
            </div>
          </div>
          <div className="preview-main">
            <header>
              Engineering <span>/</span> Knowledge base
              <div>
                <Avatar name="Aditya" />
                <Avatar name="Rahul" />
                <span className="saved">
                  <Check size={12} /> In sync
                </span>
              </div>
            </header>
            <article>
              <div className="doc-eyebrow">THE ENGINEERING NOTEBOOK</div>
              <h2>Designing Distributed Systems</h2>
              <p className="preview-lead">
                Good systems make collaboration feel effortless.
              </p>
              <h3>A shared understanding</h3>
              <p>
                Give every idea room to grow. Bring your team into the same
                space, and let{" "}
                <span className="highlight">
                  the best thinking happen together
                  <span className="fake-caret">Rahul</span>
                </span>
                .
              </p>
              <div className="quote-preview">
                “The best tools get out of the way.”
              </div>
              <p className="preview-check">
                <Check size={15} /> Local first. Always in sync.
              </p>
            </article>
            <button className="preview-open" onClick={onDemo}>
              Open the interactive editor <ArrowUpRight size={15} />
            </button>
          </div>
        </section>
        <section className="features" id="why">
          <div className="section-label">LESS FRICTION. MORE FLOW.</div>
          <h2>
            From your first thought
            <br />
            to everyone’s next step.
          </h2>
          <div className="feature-grid">
            <article>
              <Layers />
              <h3>A home for your thinking</h3>
              <p>
                Organize notes, decisions, and ideas in shared workspaces. Keep
                the context close.
              </p>
            </article>
            <article>
              <GitMerge />
              <h3>Every contribution belongs</h3>
              <p>
                Write at the same time, in the same place. Concurrent edits
                merge without overwriting a teammate’s work.
              </p>
            </article>
            <article>
              <WifiOff />
              <h3>Keep your train of thought</h3>
              <p>
                A lost connection shouldn’t interrupt a good idea. Write offline
                and sync when you’re back.
              </p>
            </article>
          </div>
        </section>
        <section className="merge-demo" id="under-the-hood">
          <div>
            <div className="section-label">BUILT TO COME TOGETHER</div>
            <h2>
              Different edits.
              <br />
              One shared document.
            </h2>
            <p>
              Two people start with the same sentence. Each makes a change.
              CoEdit’s own CRDT brings their contributions together.
            </p>
            <span className="mono">Try it. These fields are editable.</span>
          </div>
          <div className="merge-card">
            <label>
              <Avatar name="Aditya" /> Aditya’s version
              <textarea
                value={left}
                onChange={(e) => {
                  setLeft(e.target.value);
                  setMerged(false);
                }}
              />
            </label>
            <label>
              <Avatar name="Rahul" /> Rahul’s version
              <textarea
                value={right}
                onChange={(e) => {
                  setRight(e.target.value);
                  setMerged(false);
                }}
              />
            </label>
            <button className="primary" onClick={merge}>
              <GitMerge size={16} /> Merge their edits
            </button>
            {merged && (
              <div className="merge-result" role="status">
                <span>SHARED RESULT</span>
                <p>{result}</p>
              </div>
            )}
          </div>
        </section>
        <section className="reliability">
          <div>
            <Lock size={20} />
            <strong>Access with intention</strong>
            <p>Granular roles for owners, editors, commenters, and readers.</p>
          </div>
          <div>
            <Globe size={20} />
            <strong>Built for the real world</strong>
            <p>
              Durable operations, recoverable history, and synchronization
              across servers.
            </p>
          </div>
          <div>
            <Command size={20} />
            <strong>Made for your flow</strong>
            <p>
              Keyboard shortcuts, a command palette, and a space that stays out
              of your way.
            </p>
          </div>
        </section>
        <section className="closing">
          <div className="brand-mark">
            <Layers size={24} />
          </div>
          <h2>
            Your next great idea
            <br />
            doesn’t have to happen alone.
          </h2>
          <button className="primary large" onClick={onAuth}>
            Start your workspace
          </button>
        </section>
      </main>
      <footer>
        <Brand />
        <span>Thoughtfully connected.</span>
        <a href="#under-the-hood">How it works</a>
        <button className="text-button" onClick={onDemo}>
          Try the browser demo
        </button>
        <span>© {new Date().getFullYear()} CoEdit</span>
      </footer>
    </div>
  );
}
