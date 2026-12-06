# {{TITLE}}

**Task ID:** {{TASK_ID}}
**Category:** {{CATEGORY}}
**Difficulty:** {{DIFFICULTY}}
**Target repository:** {{REPOSITORY_NAME}}
**Baseline revision:** {{BASELINE_REVISION}}
**Repository snapshot fingerprint:** {{SNAPSHOT_HASH}}

---

## 1. Context

You are working in an existing {{LANGUAGE}} codebase ({{FRAMEWORKS}}). The change
is grounded in the following observed code:

{{EVIDENCE}}

## 2. Problem

{{PROBLEM}}

## 3. Current behaviour

{{CURRENT_BEHAVIOUR}}

## 4. Required behaviour

{{REQUIRED_BEHAVIOUR}}

## 5. Functional requirements

{{FUNCTIONAL_REQUIREMENTS}}

## 6. Non-functional requirements

{{NON_FUNCTIONAL_REQUIREMENTS}}

## 7. Constraints

{{CONSTRAINTS}}

## 8. Out of scope

{{EXCLUSIONS}}

## 9. Scope of the change

Affected modules:

{{AFFECTED_MODULES}}

Allowed paths:

{{ALLOWED_PATHS}}

Protected paths (must not be modified):

{{PROTECTED_PATHS}}

## 10. Acceptance criteria

{{ACCEPTANCE}}

## 11. Edge cases to consider

{{EDGE_CASES}}

## 12. Environment and setup

- Language/runtime: {{LANGUAGE}} on {{RUNTIME}}.
- Dependencies: {{DEPENDENCY_INSTALL}}.
- Database: {{DATABASE}} (connection is supplied through `DATABASE_URL`).
- Setup: {{SETUP_INSTRUCTIONS}}

## 13. How your work is evaluated

{{EXECUTION_INSTRUCTIONS}}

You will be evaluated by a change-specific tester that is independent of the
reference implementation. It checks the acceptance criteria above against both
the unmodified baseline (where the behaviour must be absent) and your updated
repository. Existing regression tests must keep passing. Do not modify the
tester, the tests or the test manifest; doing so fails test-integrity checks.

## 14. Assumptions and limitations

{{LIMITATIONS}}
