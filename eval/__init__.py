"""Kavach offline evaluation harness: synthetic 300-scenario check + 50-case red team.

Run from the repository root:

    python eval/run_eval.py

Everything runs with KAVACH_OFFLINE=1 and a temporary audit database, so no network,
no LLM provider and no repository files are touched.  Outputs are written to
eval/results.json and a compact table is printed.
"""
