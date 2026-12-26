# AGRINEST CL164+ — Continuation prompt (self-contained, no previous chat needed)

Attached: one ZIP with the current source and reports. Reply to the owner in Persian.

## Read first
1. AGENTS.md
2. reports/expert-development/CL164-STATUS-FA.md
3. reports/expert-development/CL164-CHANGELOG-FA.md

## Owner rules for this mission
- Only the Climate & Physiology engine: src/horticalc/climate/private_expert. Every block stays independent; no bridges.
- Real production code, deep integration. No parallel engine, placeholders or invented coefficients.
- No tests, builds, benchmarks or CI. Keep scientific safeguards and the private API. No new limits on the AI.
- Never claim field validation or runtime verification that did not happen.
- Record every change in the reports above. The owner wants ONE ZIP with everything inside, plus one handoff prompt.

## History
- CL146-CL155 (earlier agents): four-model evidence links, coupled leaf solve with balance checks, Pareto comparison, crop parameter scope, uncertainty, dialogue, private API/forms, field calibration. See reports/mission-to-zero/CL146-*.md and CL155-*.md. Their tests predate all CL164 changes.
- CL160-CL163: done according to the mission text; do not repeat.
- CL164, previous agent: model error isolation/fallback (01); root-interval refinement and adaptive time step (03); correlated uncertainty (05); numerical self-review (07); option uncertainty flags (08); parameter standard error/correlation (10).
- CL164, Claude (all partial): substrate water balance, water-limited growth, growth respiration, feedback to greenhouse air (02); sensor-error-aware conflicts (04); factorial leaf-model interventions (06); stress recovery and xylem-loss memory (11); new parameters registered for calibration and uncertainty (05/10/15); report and "why" dialogue lines (07/12/14).

## Remaining (no task is complete)
01 selective scheduling: execution_request still requests every node.
02 canopy/energy snapshot feedback to air; fruit respiration.
03 simultaneous solve across leaf, plant and air; recovery beyond step halving.
04 unit, spatial and temporal basis reconciliation; model-to-model contradictions.
05 full end-to-end propagation. 06 interventions for dynamic and greenhouse models.
07 automatic alternative routes for non-dynamic failures. 08 multi-objective optimization over management strategies.
09 knowledge provenance/applicability wired to models (not started).
10 identifiability and fitting of the new parameters. 11 acclimation and photoinhibition integration.
12 scenario-running dialogue that requests missing measurements. 13 specialized recommendations (not started).
14 same evidence in all languages and reports. 15 UI/settings/PDF for new inputs (frontend not touched; ask before editing outside private_expert).
16 activate disconnected capabilities (not started). 17 remove duplication and legacy wrappers (not started).

## Start point
1. Static review first: nothing from CL164 has been run. Check the new paths in plant_feedback.py and coupled_dynamic.py, and causal.interventions (up to 13 extra energy solves per report; runtime not measured).
2. Then 16 (find inactive modules and connect them), 01, 13, 09.

## New optional inputs (no defaults unless stated)
coupled_dynamic_parameters: rootzone_volume_l_plant, rootzone_field_capacity_percent (absent: saturation), vegetative_/fruit_growth_psi50_mpa, vegetative_/fruit_growth_psi_slope_per_mpa, growth_carbon_yield, memory_recovery_tau_s (absent: memory_tau_s), xylem_psi50_mpa, xylem_slope_per_mpa, xylem_repair_tau_s (absent: no repair), initial_xylem_plc (3 values; absent: intact, flagged in report).
Each history interval: irrigation_l_plant, substrate_evaporation_l_plant.
