# Complete user guide

**On this page**

- [1. Landing page and registration](#1-landing-page-and-registration)
- [2. Verify your email](#2-verify-your-email)
- [3. Log in](#3-log-in)
- [4. Create and switch workspaces](#4-create-and-switch-workspaces)
- [5. Create and find documents](#5-create-and-find-documents)
- [6. Write with blocks](#6-write-with-blocks)
- [7. Align the document title](#7-align-the-document-title)
- [8. Understand collaboration and save status](#8-understand-collaboration-and-save-status)
- [9. Share documents and manage roles](#9-share-documents-and-manage-roles)
- [10. Comments and mentions](#10-comments-and-mentions)
- [11. Version history](#11-version-history)
- [12. Download TXT, Markdown or PDF](#12-download-txt-markdown-or-pdf)
- [13. Delete, restore and permanently remove documents](#13-delete-restore-and-permanently-remove-documents)
- [14. Personal Settings, appearance and keyboard use](#14-personal-settings-appearance-and-keyboard-use)
- [15. Password reset and logout](#15-password-reset-and-logout)
- [16. Delete an account carefully](#16-delete-an-account-carefully)
- [17. Explore browser demo mode](#17-explore-browser-demo-mode)


Follow this guide from a first visit through shared writing, recovery and account management. Illustrations explain the actual controls and flows; they are **not screenshots**. Some controls appear only when your role permits the action.

![An orientation to the editor](assets/diagrams/editor-map.png)
*Illustration: navigation, document controls, title and block content have distinct jobs.*

## 1. Landing page and registration

Use **Log in** for an existing account. From the authentication screen, choose **Create an account** to register. The landing page's writing action also leads an unauthenticated visitor into authentication.

Enter the requested name, email and password, then submit. Expect a verification step, not immediate access to an authenticated workspace. New/reset passwords require at least 11 characters and must fit the implementation's 72-byte UTF-8 limit. A long non-ASCII password can reach that byte limit sooner than expected.

**Common mistake:** assuming a local test message will arrive in a real mailbox. Local Docker uses Mailpit.

## 2. Verify your email

![Account lifecycle](assets/diagrams/auth.png)
*Illustration: register, receive the message, confirm verification, then log in.*

Open Mailpit at `http://localhost:8025`, select the newest verification message and follow its link. Complete the verification action shown. Then return to login. Public installations require separately configured real mail delivery.

If needed, use **Resend verification** and respect the cooldown. Newer links replace older ones, and links expire. Opening an old message repeatedly will not fix an expired token.

## 3. Log in

Enter your verified email and password and choose **Log in**. The password field and button have a 16px gap in this version. **Forgot password?** and **Resend verification** remain available around the form.

A successful login opens the authenticated application. An unverified account must complete verification first; resetting its password is not a verification shortcut.

## 4. Create and switch workspaces

Use the workspace switcher in the sidebar, then **Create a workspace**. In the modal, **Back** sits above the heading at the top-left and Close remains at the top-right. Enter the workspace name and choose **Create workspace**.

Expect the new workspace to become available in the switcher. Back returns from the creation flow; Close dismisses it. Neither action is the submit button.

Use the same switcher to select another workspace. Documents and membership belong to the selected workspace. If a workspace is missing, check which account is logged in and whether its invitation has been accepted.

## 5. Create and find documents

Choose **New document**, enter **Document title**, then **Create document**. If a workspace must be created first, complete that step and continue. A blank editor invites you to start writing.

The sidebar offers Overview, Recent, Favorites, Shared with me and Trash. The favorite/star control marks a document for quick access. Search and the command palette help navigate without scrolling through every document; **Ctrl+K** opens the palette.

Search uses the server for authenticated content, so it is not a promise to search every unseen document while offline.

## 6. Write with blocks

A block is one unit of document content, such as a paragraph or heading. Click into the editor and type. Use **+ Block**, the active-block formatting control, or a block's menu to change structure.

| Format | Use it for | Example |
|---|---|---|
| Paragraph | Ordinary prose | Meeting summary |
| Heading | Section labels | Next steps |
| Bullet | Unordered items | Discussion topics |
| Number | Ordered items | A short procedure |
| Quote | Quoted text | A statement to discuss |
| Code | Code-like text | A command example |
| Divider | Visual separation | Between sections |
| Checklist | Trackable items | Prepare the draft |

The block grip/menu includes **Turn Into**. **Ctrl+/** opens the formatting menu. Width controls switch between comfortable and wide layouts locally. These are supported block formats, not a full inline rich-text word processor. Do not expect collaborative undo/redo or a separate typing indicator.

## 7. Align the document title

![Title alignment choices](assets/diagrams/title-alignment.png)
*Illustration: only the title changes alignment; the document body keeps its existing layout.*

Use the Left, Center or Right alignment icons near the title. Left is the default. The selected control is indicated, and an authorized change updates the title immediately.

Owners and editors can change alignment; commenters and viewers can see it but cannot write it. The setting saves through the document metadata API and is visible to other collaborators after metadata refresh, normally about two seconds for an open authenticated document. Refreshing or restarting the backend should retain a committed setting because it is stored in PostgreSQL.

Alignment writes require connectivity. A failed save is reported and the display returns to the committed value. A later concurrent authorized change can replace yours. The setting does not change the body or enter the text CRDT queue.

For renaming and visibility, use **Document settings** or the title's settings action, then **Save settings** if your effective owner role permits it. Alignment controls do not rename the title.

## 8. Understand collaboration and save status

Open the same document as two authorized users in separate browser sessions. Type short edits and watch the views settle. Avatars show other present users; colored cursors/selections show their positions. An available avatar can follow the user's known block.

![Concurrent users and a shared result](assets/diagrams/collaboration.png)
*Illustration: clients may temporarily differ while changes travel, then converge.*

Read the synchronization status before closing a page with recent work. A visible local edit can still be pending. Presence is temporary and may take a short time to disappear after a sudden disconnect. Cursor colors may repeat and are not a permanent identity record.

To explore offline behavior, disconnect an already loaded document, make a small text edit, then reconnect and wait for synchronization. Do not clear site data while edits are pending. Account, sharing and alignment actions are not part of offline text editing.

## 9. Share documents and manage roles

Open **Share** in the document toolbar. Document-specific access and public links serve different purposes. A public link is read-only and expires; anyone with an active link can read it. Revoke links when access should end.

Workspace owners manage members/invitations through **Manage workspace and members** in Personal Settings. Invitations are copied links tied to the invited email; this flow does not automatically send invitation email. Grant document permissions to existing workspace members.

![Access levels](assets/diagrams/permissions.png)
*Illustration: a role grants specific actions, not unrestricted access to the entire application.*

| Role | Everyday document behavior |
|---|---|
| Owner | Edit, discuss and manage document settings/sharing/history restoration |
| Editor | Edit content/alignment, discuss and create checkpoints |
| Commenter | Read and discuss, but not edit document content |
| Viewer | Read; no content edits or comments |

Actual document ownership is additionally required for Trash/restore/permanent deletion. Explicit document access can override workspace fallback. Making a document private does not revoke an already active public link. See [the complete permission rules](08-SECURITY-AND-PERMISSIONS.md).

## 10. Comments and mentions

Use **Open comments**, write a **New comment**, then **Post comment**. Use **Reply…** and **Send reply** for a thread. Authorized commenters/editors/owners can discuss and resolve threads; a viewer cannot post.

Mentions use an exact `@email` matching a workspace member. Do not assume an advanced people-picker exists. Mention notifications are in-app; they are not a promise of outgoing email. Comments are separate records, not characters inserted into the document.

## 11. Version history

Open **Version history** to inspect checkpoints. An editor or owner can choose **Create checkpoint**; **Ctrl+S** is the checkpoint shortcut. Select a version to preview it. An effective document owner can choose **Restore this version**.

Restoration emits new operations representing the restored content; it does not erase or rewind the operation log. Checkpoint/history recovery and Trash recovery solve different problems. Neither replaces database backups.

## 12. Download TXT, Markdown or PDF

Open **Document settings**, find **Download document**, then select the desired format.

![Choosing an export format](assets/diagrams/exports.png)
*Illustration: readable exports serve different uses; none is a full application database backup.*

| Format | Best for | Expectation |
|---|---|---|
| TXT | Plain readable text | Minimal formatting |
| Markdown | Text with structural markup | Useful in Markdown tools |
| PDF | A shareable fixed-layout document | Title alignment preserved; body layout unchanged |

PDF uses embedded font handling and A4 pages. Unsupported glyphs can produce an explicit error; use TXT/Markdown if needed. Exporting does not modify the source CRDT. An authenticated export checks access; do not assume it is available when the server cannot confirm authorization.

## 13. Delete, restore and permanently remove documents

The actual owner can choose **Move to Trash…** in Document settings. The document leaves normal use and active public links are revoked.

![Trash and restoration](assets/diagrams/lifecycle.png)
*Illustration: restoring is possible after soft deletion; permanent deletion is a separate destructive action.*

Open **Trash** in the sidebar. Choose **Restore** to bring back a document, or **Delete forever** and type the requested `DELETE` confirmation to permanently remove it. Restoring preserves content, history, comments and permissions but does not revive old public links.

**Common mistake:** expecting permanent deletion to be recoverable through history. It is not.

## 14. Personal Settings, appearance and keyboard use

Open the profile/settings gear for **Personal Settings**. Choose Light or Dark appearance. Workspace owners can use **Manage workspace and members**. Account deletion lives in the separate Danger Zone.

Use Tab to move among interactive controls, Enter/Space to activate controls and the provided close actions to dismiss dialogs. Ctrl+K opens the command palette; Ctrl+/ opens block formatting; Ctrl+S creates a checkpoint when permitted. These documented controls do not constitute a completed accessibility audit. Live mobile/focus behavior still requires browser validation.

## 15. Password reset and logout

Choose **Forgot password?** on login, request a reset, then open the newest email and set a new password. Local messages appear in Mailpit. Reset tokens are single-use and expire; resetting revokes earlier sessions.

Use **Log out** in Personal Settings when finished. Avoid logging out or clearing browser data as a remedy for unsynchronized local work; preserve pending edits and resolve connectivity first.

## 16. Delete an account carefully

In Personal Settings, open **Delete Account…** in the Danger Zone. Read the warning, enter the current password, type `DELETE` and choose **Permanently delete account** only if intended.

Deletion can be blocked when a workspace you own contains other people's documents. Resolve that situation before retrying. When allowed, owned data and personal records are removed and sessions revoked; retained references in other people's content use a deleted-account identity. Backups, exports and other devices' copies are not remotely erased.

Workspace deletion is a separate destructive operation that can remove all workspace documents. Do not confuse it with leaving a workspace or deleting one document.

## 17. Explore browser demo mode

![Local demo boundaries](assets/diagrams/demo.png)
*Illustration: local demo tabs exchange changes without authenticated server workspaces.*

Use **Explore the live editor** on the landing page or **Explore without an account** on authentication screens. The demo uses browser storage and same-origin tab messaging, with a local identity and one shared local document.

Try typing in two tabs, changing block formats and exporting a copy. Demo history/comments are local demonstrations, not proof of backend persistence. Creating real workspaces/documents requires an account. Avoid private data in a casual demo; use **Leave demo** to return.

---

[Documentation home](README.md) · [Previous guide](02-GETTING-STARTED.md) · [Next guide](04-REAL-TIME-COLLABORATION.md)
