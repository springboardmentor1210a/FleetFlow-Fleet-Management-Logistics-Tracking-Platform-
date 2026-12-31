# FleetFlow testing report

31 December 2026 | Local Windows environment | Python 3.12.4 | Node.js 24.16.0

## Test summary

### 19 backend tests passed   /   0 failures   /   0 errors

The backend suite completed in 13.552 seconds. Five additional HTTP and source checks passed. The frontend production build completed in 11.78 seconds with one bundle-size warning. These checks support a local demonstration. Full operational acceptance remains open.

### Service and login checks

Requests used the local Vite frontend on port 5173 and FastAPI on port 8000. The vehicle request went through the frontend proxy without a token.

| ID | Expected behavior or observed response | Result |
|---|---|---|

| S01 | Frontend GET / returned HTTP 200. | Pass |

| S02 | API GET /health returned HTTP 200 and reported FleetFlow API healthy. | Pass |

| S03 | API GET /docs returned HTTP 200. | Pass |

| S04 | GET /api/vehicles returned HTTP 401 with Authentication required. | Pass |

| S05 | Served Login.jsx returned HTTP 200 and contained no prior demo label or password. | Pass |

### Build observation

Vite produced an 848.67 kB minified JavaScript chunk (238.55 kB gzip), above its 500 kB warning threshold. Measure initial page load and consider loading report and tracking modules on demand. The warning alone does not establish a performance failure.

### Environment and reproduction

Windows with Python 3.12.4 and Node.js 24.16.0. In backend, activate the virtual environment and run python -m unittest discover -s tests -v. In frontend, run npm run build. This review directed build output to a temporary folder to preserve the existing distribution.

### Acceptance checks still pending

Run a complete browser journey from registration through dispatch and delivery. Check vehicle edits, attendance, maintenance, invalid shipment transitions and GPS reconnects. Verify PostgreSQL migrations, scheduled Celery jobs, live routing and external messages in staging. Browser compatibility and load testing remain open.

## Backend test results

### Individual assertions

Each row summarizes the behavior checked by one passing unittest case. The suite includes isolated database tests and simulated background jobs.

| ID | Expected behavior or observed response | Result |
|---|---|---|

| B01 | Password change succeeds after the driver verifies the current password. | Pass |

| B02 | The driver cannot reuse the current password as the new password. | Pass |

| B03 | An incorrect current password leaves the stored password unchanged. | Pass |

| B04 | A driver application requires manager approval. | Pass |

| B05 | The removed Google login route remains unavailable. | Pass |

| B06 | Only administrators can create managers and review manager applications. | Pass |

| B07 | The HTTP registration flow authenticates only after administrator approval. | Pass |

| B08 | Checking registration status requires the registration token. | Pass |

| B09 | Rejection discards the password hash without creating a user. | Pass |

| B10 | A pending request creates no user. After approval, status returns a login token. | Pass |

| B11 | Job history records a simulated local task failure. | Pass |

| B12 | Job history retains a result when a task finishes before dispatch returns. | Pass |

| B13 | A missing successful result can be recovered into job history. | Pass |

| B14 | Unavailable queue service with local fallback disabled returns service unavailable. | Pass |

| B15 | A local task runs and saves its result without Redis. | Pass |

| B16 | An in-app notification is created and a duplicate is suppressed. | Pass |

| B17 | Opted-in external channels record missing delivery configuration. | Pass |

| B18 | Dispatcher reports omit sensitive fuel, driver and maintenance information. | Pass |

| B19 | Report metrics and Excel and PDF exports satisfy the test assertions. | Pass |

### Evidence and interpretation

The five modules in backend/tests cover passwords (3), registration and access (7), jobs (5), notifications (2) and reports (2). The exception logged during B11 was intentional. The test verified that the failure was saved. The pass count is not a measure of code coverage.
