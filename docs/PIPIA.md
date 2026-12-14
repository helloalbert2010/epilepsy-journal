# Personal Information Protection Impact Assessment

**Status:** Engineering draft for project-owner review  
**Assessment date:** 2026-12-14  
**Scope:** Current browser-based EpilepsyCare prototype and its AI-assisted features

This document records the current technical data flow and unresolved release decisions. It is not a legal opinion or a completed assessment by the responsible personal-information processor. The product owner must identify the responsible legal entity and review applicable law before collecting real patient information.

## System and data flow

| Activity | Data involved | Destination and current storage |
| --- | --- | --- |
| Create and review a journal event | Health narrative, event time, symptoms, medication, injury, witness and recovery details | IndexedDB in the current browser |
| Attach images | Image files and user-entered descriptions | Original files in IndexedDB. If image recognition is requested, the image is sent through the app API to Zhipu AI |
| Transcribe a recording | User-recorded audio and resulting transcript | Audio is sent through the app API to Zhipu AI. The transcript is placed in the browser's event editor |
| Organize an event | Narrative, image descriptions, follow-up answers and generated draft | Text payload is sent through the app API to DeepSeek. The reviewed event is stored in IndexedDB |
| Review records with the assistant | User question, recent conversation context and selected structured event fields | Payload is sent through the app API to DeepSeek. Conversation history is stored in browser localStorage |
| Protect the API | Request origin, request size, and client IP-derived rate-limit key | Origin and body size are checked. The current rate limiter is process-local and is not shared across serverless instances |
| Exercise data rights | User-created events, image attachments, AI conversation history and local AI consent choice | History page exports event data, original images and conversations to a local JSON download; bulk deletion removes user events, attachments, conversations and consent |

The Supabase migration in this repository is not currently connected to the application. There is no account system, server-side patient record store, or cross-device sync in the current implementation.

## Purpose and necessity

The application supports personal event recording, organization of user-provided notes, and review of those notes before a clinical appointment. AI calls are optional and occur after an affirmative in-product consent action. Manual entry and review remain available without AI consent.

The product owner should confirm that each field and each AI request is necessary for these purposes. AI outputs remain drafts for user verification and must not be presented as a diagnosis or treatment decision.

## Identified risks and current controls

| Risk | Current or planned control | Residual issue |
| --- | --- | --- |
| Health information is sent to external model providers | First-use consent describes providers and payload categories. Manual workflows remain available | Provider legal entities, processing regions, retention, subprocessors, and deletion terms have not been verified or recorded |
| Browser/device loss or shared-device access exposes local records | Data remains in browser storage and is not synchronized by this app | No application-level account boundary, device lock, encryption-at-rest control, or remote revocation |
| Records may be lost when site data is cleared | Local export and deletion controls are available | Export file contains sensitive data and needs careful user handling guidance |
| Untrusted sites attempt to invoke paid APIs | Same-origin request check, per-route process-local rate limits, request validation, body/upload size limits and upload magic-byte checks | Process-local limits are not a production-grade shared quota. Direct API callers are not authenticated |
| Model output is mistaken for clinical advice | Prompt restrictions, output checks, medical-decision refusal, draft/AI labels, first-use consent and user review | Rule-based output filtering is incomplete and requires ongoing evaluation |
| Acute emergency is handled as a journaling task | Home-page emergency-service prompt for prolonged/repeated seizures, breathing difficulty or severe injury | Text is a concise escalation prompt and not a substitute for approved emergency guidance |

## Decisions required before real-patient operation

- Record the responsible organization or individual, jurisdiction, privacy contact, and rights-request process.
- Verify and record each AI provider's contracting entity, processing location, retention, subprocessors, security measures, and deletion process.
- Decide whether production AI endpoints require authenticated accounts or a shared, durable quota service. Do not rely on process-local rate limits as the only production abuse control.
- Review consent wording, withdrawal behavior, retention, deletion and export with the responsible privacy/legal reviewer.
- Select a repository license only after the rights holder approves the permissions to grant.
- Define an incident-response contact and process for unauthorized disclosure or security events.
- Review the emergency copy with a qualified clinical reviewer for each intended deployment region.

## Approval record

| Reviewer | Role | Decision | Date |
| --- | --- | --- | --- |
| Pending | Project owner / personal-information processor | Pending | Pending |
| Pending | Privacy or legal reviewer | Pending | Pending |
| Pending | Clinical reviewer for emergency copy | Pending | Pending |
