import { registerChangelogNotes } from 'release-please'
import { DefaultChangelogNotes } from 'release-please/build/src/changelog-notes/default.js'

// Drafts advance the version without creating tags. Keep the pinned writer's
// commit links and sections, but use a plain heading in both outputs.
registerChangelogNotes('default', options => new DefaultChangelogNotes({
  ...options,
  headerPartial: '## {{version}} ({{date}})\n',
}))
