# DevTrack Data Dictionary

This document defines the MongoDB collections, fields, constraints, and relationships used by DevTrack.

## 1. `users`
| Field | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key | Auto-generated |
| `name` | `String` | Required, 2–80 chars, trimmed | Display name |
| `email` | `String` | Required, unique, lowercase, max 254 | Normalized email |
| `passwordHash` | `String` | Required, `select: false` | `bcrypt` hash (never returned in API) |
| `avatarUrl` | `String` | Optional | Profile image URL |
| `createdAt` / `updatedAt` | `Date` | Auto-managed | Mongoose timestamps |

## 2. `projects`
| Field | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key | Auto-generated |
| `name` | `String` | Required, 3–80 chars | Project display name |
| `key` | `String` | Required, unique, immutable, `/^[A-Z][A-Z0-9]{1,7}$/` | Prefix for issue keys |
| `description` | `String` | Max 5000 chars | Project summary |
| `owner` | `ObjectId` | Ref `User`, required, immutable, indexed | Project owner |
| `members` | `Array<{user, role}>` | Unique users, cannot include `owner` | `role: 'member'` |
| `issueSequence` | `Number` | Min `0`, default `0` | Atomic counter for `KEY-001` |
| `status` | `String` | `'active' \| 'archived'` | Project lifecycle state |

## 3. `issues`
| Field | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key | Auto-generated |
| `issueKey` | `String` | Required, unique, immutable | Format `KEY-001` |
| `project` | `ObjectId` | Ref `Project`, required, immutable | Parent project |
| `title` | `String` | Required, 5–150 chars | Issue summary |
| `description` | `String` | Max 5000 chars | Plain-text details |
| `type` | `String` | `'bug' \| 'feature' \| 'task' \| 'improvement'` | Work item category |
| `priority` | `String` | `'critical' \| 'high' \| 'medium' \| 'low'` | Urgency |
| `status` | `String` | `'open' \| 'in_progress' \| 'resolved' \| 'closed'` | Workflow state |
| `reporter` | `ObjectId` | Ref `User`, required, immutable | Must belong to `project` |
| `assignee` | `ObjectId \| null` | Ref `User`, optional | Must belong to `project` |
| `labels` | `String[]` | Optional | Topic tags |
| `dueDate` | `Date` | Optional | Target due date |
| `resolvedAt` | `Date` | Optional | Set when resolved/closed |

## 4. `comments`
| Field | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key | Auto-generated |
| `issue` | `ObjectId` | Ref `Issue`, required | Indexed with `createdAt` |
| `author` | `ObjectId` | Ref `User`, required | Must belong to issue's project |
| `content` | `String` | Required, max 5000 chars | Rendered as plain text |

## 5. `activities`
| Field | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key | Auto-generated |
| `project` | `ObjectId` | Ref `Project`, required | Indexed with `createdAt: -1` |
| `issue` | `ObjectId` | Ref `Issue`, optional | Indexed with `createdAt: -1` |
| `actor` | `ObjectId` | Ref `User`, required | User who triggered event |
| `action` | `String` | Required | e.g. `issue_created`, `status_changed` |
| `changes` | `Array<{field, before, after}>` | Optional | Field-level audit diff |
| `createdAt` | `Date` | Auto-managed | Immutable event timestamp |
