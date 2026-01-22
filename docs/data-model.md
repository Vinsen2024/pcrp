# Data Model

- ReviewTask: core review workflow unit.
- ReviewRecord: human review submissions for tasks.
- ReviewDecision: canonical decision per ISBN.
- ReviewAttachment: file uploads tied to sessions/records.
- UploadSession: temporary upload grouping for attachments.
- MachineReviewJob: automated review execution record.
- MachineReviewFinding: matched term/context hits.
- MachineReviewFeedback: human feedback for findings.
- SensitiveTerm: term list for automated detection.
- RiskSignal: normalized signals emitted by reviews.
