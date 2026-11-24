<!--
CHANGELOG:
- v1: Repair prompt for schema validation failures during extraction
-->

Your previous output failed schema validation.

VALIDATION ERRORS:
{{validationErrors}}

PREVIOUS OUTPUT:
{{previousOutput}}

ORIGINAL DOCUMENT:
<document_content>
{{documentText}}
</document_content>

FIX INSTRUCTIONS:
- Correct the fields that caused validation errors.
- Ensure all dates follow YYYY-MM-DD format strictly.
- Ensure numeric fields like amount and durationMonths are numbers or null, not strings.
- Return the complete corrected JSON object matching the required schema.
