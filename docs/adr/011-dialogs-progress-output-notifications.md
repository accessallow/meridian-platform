# ADR 011: Dialogs, wizards, progress, output and notifications

- **Status:** Accepted
- **Date:** 2026-10-30

## Context

Phase 5 builds the specification's section 8: `DialogDisplayer` with `NotifyDescriptor` and
`DialogDescriptor`, a wizard framework with a New… (Templates) infrastructure, progress handles and
a `TaskRunner`, the Output window (`IOProvider`), and notifications with a notification centre. The
status bar shows the progress indicator and the notification bell. NetBeans builds these on Swing
dialogs, `ChangeListener`s on wizard panels, `RequestProcessor` and `InputOutput` streams. Several
mechanisms had to be chosen.

## Decision

### Services are application-wide injectables

`DialogDisplayer`, `WizardService`, `ProgressService`, `IOProvider` and `NotificationService` are
`providedIn: 'root'`, like `NodeClipboard`. Code calls them without depending on a module being
enabled, which matters for errors reported early in startup. Their modules add only the UI
contributions: messages, File › New…, the Output view, and the status bar widgets.

### Dialogs (`@meridian/dialogs`)

- **Descriptors are classes with signals.** `NotifyDescriptor.Message`, `.Confirmation` and
  `.InputLine` are static aliases of `MessageDescriptor`, `ConfirmationDescriptor` and
  `InputLineDescriptor`, so both NetBeans-style `new NotifyDescriptor.Confirmation(...)` and
  direct imports work.
  - `title`, `message`, `valid` and the notification line (`error`, `warning`, `info`) are
    writable signals.
  - Standard option sets (`ok`, `okCancel`, `yesNo`, `yesNoCancel`) or custom `DialogOption`s
    define the buttons.
- **`notify()` resolves with a string `DialogResult`**: the id of the button pressed, or
  `'closed'` for Escape. NetBeans returns option objects; strings are simpler to compare and to
  extend with custom options.
- **"OK enabled only when valid".** Accepting buttons (`ok`, `yes`, or `accepts: true`) are
  enabled while `canAccept()` is true. That is `valid()` plus the subclass's own check (the input
  line's `validate`).
  - A `DialogDescriptor` content component sets `valid` by injecting `DialogDescriptor`.
  - `accept` runs before the dialog closes. If it throws, the dialog stays open and shows the
    error, which suits server-side validation.
- **CDK Dialog.** Dialogs are CDK dialogs:
  - `role="dialog"`, or `alertdialog` for warnings, errors and questions;
  - `aria-modal`, labelled by the title and described by the message;
  - the focus is trapped and restored on close;
  - backdrop clicks are ignored, as in desktop modal dialogs.
  - Enter presses the default button (except inside buttons and text areas), and Escape resolves
    `'closed'`.
  - The frame components load with `import()` on first use.
- **Wizards.** `WizardDescriptor` owns no data. The code that builds a wizard keeps the data in
  signals and hands them to panels as `inputs`.
  - **Branching.** The panel list is a function that reads signals, so the list and the steps side
    bar follow the data.
  - **Validity.** A panel's `validate()` returns its error or `null`, so the reason a panel is
    invalid is always shown. A panel component can also set `WizardPanelContext.valid`, `warning`
    and `info`; the context lives as long as the wizard.
  - **Next** needs the current panel to be valid. **Finish** needs every panel to be valid, on the
    last panel or on one marked `finishable`.
  - **Finish** is async. It gets a `WizardProgress` (an `AbortSignal` plus `report(message,
fraction)`) and shows a progress bar. An error keeps the wizard open; Cancel aborts.
  - **Nesting.** A wizard may appear in another's panel list and contributes its panels there.
    Each panel keeps its own validation closures.
  - **Identity.** Panels are matched by id, so a recomputed list keeps the panel's component and
    focus.
  - `DialogDisplayer.runWizard()` resolves with the finish result or `null`. It is a separate
    method because a wizard is not a `NotifyDescriptor` here.
- **Registered wizards and templates.**
  - **Registration.** `registerWizards()` fills the `Wizards` folder. `registerTemplates()` fills
    `Templates/<category>`, and `templateCategory()` names and orders the categories.
  - **Lazy factories.** Each entry's lazy instance is a factory that returns a `WizardDescriptor`.
    The factory runs in the contributing module's injection context, so it can `inject()`.
  - **New….** File › New… (`Ctrl+Alt+N`, the substitute for the reserved `Ctrl+N`) runs the New
    wizard. Its first panel, Choose Template, has category and template listboxes and the
    description. Once a template is chosen, its wizard is created and nested after Choose
    Template, as in NetBeans' New File wizard.

### Progress (`@meridian/progress`)

- **Handles.** `ProgressService.createHandle(name, { cancellable })` returns a `ProgressHandle`
  with signals: name, message, total (`null` while indeterminate), done, fraction and state.
  - Cancelling aborts the handle's `AbortSignal` with an `AbortError`.
  - `run(name, work, options)` starts and always finishes the handle.
- **Status bar.** The indicator (`StatusBar/Right`, position 9000) shows the latest task and how
  many others are running, with a Cancel button. A click opens a list of all running tasks, each
  with its own progress bar and Cancel button, in a CDK connected overlay that traps the focus.
- **TaskRunner.**
  - `new TaskRunner({ concurrency, throttleMs })` is a plain class, not a service: each user owns
    its queue, as with `RequestProcessor`.
  - `post(work, { signal, delayMs })` returns `{ state, result, cancel }`. Cancellation works
    while the task is queued or running.
  - `create(work)` gives a re-schedulable, debounced task. Scheduling it again cancels the
    previous run.
- **Workers.** `runInWorker(fn, args, { signal })` runs a self-contained function in a worker
  created from a `blob:` URL and terminates it on abort. No build step or worker file is needed.
  The cost: the function cannot close over anything, and a Content Security Policy must allow
  `worker-src blob:`.

### Output (`@meridian/output`)

- **Tabs.** `IOProvider.getIO(name, newIO)` returns an `InputOutput` with `out` and `err`
  `OutputWriter`s. `print`/`println` accept newlines and an optional link: a click handler, or
  `{ onClick, important }`.
- **ANSI subset.** The supported codes are reset, bold, normal intensity, the 16 foreground
  colours and the default colour. Other escape sequences are removed, and the style carries over
  between writes, per stream.
- **Storage.** Lines are immutable objects in a bounded buffer of 10,000 lines. A version signal
  republishes the buffer, so writing is cheap and views update on the next render.
- **The Output window** (`meridian.output`, `output` mode) has:
  - a tab per `InputOutput`, following the WAI-ARIA tabs pattern;
  - Clear, Wrap Lines (a toggle), Close Tab and Find;
  - Find as the view's handler for the Find callback action (`Ctrl+F`), with match count,
    next/previous and highlights;
  - stick-to-bottom scrolling, which stops while the user has scrolled up.
  - Hyperlinks are buttons, so they work with the keyboard. Text is bound through `textContent`
    so that template whitespace never shows in the preformatted output. The output is a
    `role="log"` region that can take the focus.
- `io.select()` opens the Output window through `WindowManager` when it is available.

### Notifications (`@meridian/notifications`)

- **Priorities.** `low` goes only to the centre. `normal` also shows a balloon that hides after
  its timeout. `high` keeps its balloon until it is dismissed.
- **Balloons.** A balloon pauses its timeout while the pointer or focus is on it (WCAG 2.2.1). It
  is a `status`, or an `alert` for errors, inside a polite live region.
- **Bell and centre.** The bell (`StatusBar/Right`, 9100) shows the unread count. It opens the
  centre: the history of the last 100 notifications, with actions, expandable details and
  remove, plus Clear All. Opening the centre marks everything read. View › Notifications opens it
  too.
- **Exception reporter.** The module adds a log sink. Errors that the shell's `ErrorHandler`
  logs under `ERRORS_LOG_SOURCE` (`meridian.errors`) become "Unexpected exception" notifications
  with the stack trace as details. The shell never calls the notifications API, so the reporter
  is replaceable. `notify()` is safe inside a `computed` or a log sink because it writes
  `untracked`.

### Explorer integration

`ExplorerManager`'s Delete handler asks "Are you sure you want to delete …?" (Yes/No) through
`DialogDisplayer`. `confirmDelete` turns the question off. This adds `meridian.dialogs` to the
explorer's dependencies, which ADR 003's table now shows.

## Consequences

- All four services work without their modules, with no UI; the modules can be disabled.
- The status bar's popups and balloons render inside their widgets. An application without the
  shell's status bar gets no balloons, but notifications still reach `NotificationService`.
- Output lines are virtualised, except with Word Wrap (ADR 020). The 10,000-line cap still
  bounds memory; Find searches only what is kept.
- `runInWorker` functions must be self-contained. Bigger worker code should use a bundled worker
  file (`new Worker(new URL('./x.worker', import.meta.url))`) with `TaskRunner`.
- The "Customize Toolbars" dialog (specification section 12) can now be built on
  `DialogDescriptor`. It belongs with the Options work in Phase 7.
