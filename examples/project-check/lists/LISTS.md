# The lists

## Requests

| Column | Type to choose | Required | Indexed | Written by | Notes |
| --- | --- | --- | --- | --- | --- |
| Title | Already there | Yes |  | the app | What is asked for. |
| RequestId | Single line of text | Yes | Yes | the app |  |
| Status | Single line of text |  |  | the app | new, approved or refused. |
| Amount | Number, 0 decimal places |  |  | the app |  |
| AskedBy | Single line of text |  |  | the app | Email address. |
| DecidedOn | Date and time, include time |  |  | the app |  |

## Decisions

| Column | Type to choose | Required | Indexed | Written by | Notes |
| --- | --- | --- | --- | --- | --- |
| Title | Already there | Yes |  | the app |  |
| RequestId | Single line of text | Yes | Yes | the app |  |
| Decision | Single line of text | Yes |  | the app |  |
| DecidedBy | Single line of text |  |  | the app |  |

## Messages

| Column | Type to choose | Required | Indexed | Written by | Notes |
| --- | --- | --- | --- | --- | --- |
| Title | Already there | Yes |  | the app | Subject. |
| SendTo | Multiple lines of text, plain text | Yes |  | the app | Addresses with a ; between them. |
| Body | Multiple lines of text, plain text |  |  | the app |  |
| Status | Single line of text |  |  | the app | Pending or Sent. |
| SentAt | Date and time, include time |  |  | a flow |  |
