@echo off
REM Run this from your project root (the folder that contains firebase.json).
REM It deletes only the old duplicate rules files .
REM It does NOT touch IndexedDB code, firebase.ts, or any of your storage features.

if not exist firebase.json (
  echo Run this from the project root, next to firebase.json.
  exit /b 1
)

if exist src\services\storage.rules (del src\services\storage.rules & echo deleted src\services\storage.rules)
if exist src\services\firestore.rules (del src\services\firestore.rules & echo deleted src\services\firestore.rules)

if not exist storage.rules echo WARNING: root storage.rules is missing. Copy it from this bundle.
if not exist firestore.rules echo WARNING: root firestore.rules is missing. Copy it from this bundle.
echo Done.
