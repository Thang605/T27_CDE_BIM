# CDE-OpenBIM Public REST API Documentation

## Authentication

All API endpoints require an API key in the `X-API-Key` header:

```
X-API-Key: cde_your_api_key_here
```

Rate limit: 100 requests per minute per API key.

## Base URL

```
https://your-domain.com/api/v1
```

---

## Endpoints

### Documents

#### `GET /api/v1/documents`

List documents with optional filters.

| Parameter | Type | Description |
|-----------|------|-------------|
| projectId | string | Filter by project |
| discipline | string | Filter by discipline (ARC, STR, MEP, etc.) |
| status | string | Filter by status (WIP, PENDING, APPROVED, PUBLISHED, REJECTED) |
| page | number | Page number (default: 1) |
| limit | number | Items per page (default: 20) |

**Response:**
```json
{
  "documents": [
    {
      "id": "uuid",
      "nameCode": "PRJ01-ZN01-ARC-L01-DR-A-0001",
      "discipline": "ARC",
      "status": "APPROVED",
      "revision": "P01.02",
      "fileName": "original.ifc",
      "fileSize": 15728640,
      "project": { "code": "PRJ01", "name": "My Project" },
      "uploader": { "name": "John", "email": "john@example.com" }
    }
  ],
  "total": 42,
  "page": 1,
  "totalPages": 3
}
```

---

### Issues

#### `GET /api/v1/issues`

List issues with optional filters.

| Parameter | Type | Description |
|-----------|------|-------------|
| projectId | string | Filter by project |
| status | string | OPEN, IN_PROGRESS, RESOLVED, CLOSED |
| priority | string | LOW, MEDIUM, HIGH, CRITICAL |
| page | number | Page number |
| limit | number | Items per page |

#### `POST /api/v1/issues`

Create a new issue.

**Body:**
```json
{
  "projectId": "uuid",
  "title": "Clash: HVAC duct vs beam D1",
  "description": "Optional description",
  "priority": "HIGH",
  "assigneeEmail": "engineer@company.com"
}
```

---

### Projects

#### `GET /api/v1/projects`

List all projects.

```json
[
  {
    "id": "uuid",
    "name": "Sunrise Phase 1",
    "code": "PRJ01",
    "status": "ACTIVE",
    "_count": { "documents": 45, "issues": 12, "members": 8 }
  }
]
```

---

## Error Responses

```json
{
  "error": "Human-readable error message"
}
```

| Status | Meaning |
|--------|---------|
| 400 | Bad request / validation error |
| 401 | Missing or invalid API key |
| 429 | Rate limit exceeded |
| 500 | Server error |

---

## Standards

- **ISO 19650-2** naming convention
- **BCF 2.1** issue format
- **IFC 4.0** building model format

© 2026 CDE-OpenBIM
