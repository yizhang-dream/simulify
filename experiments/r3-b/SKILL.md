---
name: omission-audit-manuscript
description: Audit missing reasoning, write a complete manuscript, and map its beats verbatim onto an existing interactive 3D lesson kit.
---

# Omission Audit and Verbatim Manuscript Pipeline

Assign the narrative Writer and the interactive Builder distinct responsibilities. The manuscript is the handoff and the source of truth for the reader.

## Phase 0 · Omission Audit — Writer

Compare the prompt, source material, and any prior draft. List each place where an assumption, definition, intermediate state, inference, or independent check is missing. For every gap, record what the reader knows beforehand and what justifies the next claim.

## Phase 1 · Verbatim Long-Form Manuscript — Writer

Resolve each gap in reading order. Preserve the question, definitions, full derivations, and checks in self-contained prose. Give each reasoning beat a stable ID and state what a viewer should see change, what stays fixed, and how the final state supports the claim. Review the manuscript before handing it to the Builder. Send substantive corrections back through the Writer.

## Phase 2 · 1:1 Beat Mapping and 3D Stage Build — Builder

- Render every authored heading, paragraph, list item, and equation in sequence. Translate formatting into semantic markup and use local math rendering. Preserve the wording and formula source exactly.
- Bind each beat ID to one rewindable stage state in the shared kit. Encode quantities and relationships with solid geometry, use a few callouts to name the relevant objects, and connect reader selection to the corresponding beat.
- Drive controls, stage geometry, and live numbers from the same model. Test a midpoint, endpoint, and replay for each beat. Check source-to-reader parity, math rendering, responsive layout, theme, and representative screenshots.
