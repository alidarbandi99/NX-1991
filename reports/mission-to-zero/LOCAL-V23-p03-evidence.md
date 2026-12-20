# P03 — شواهد عددی و قراردادی، بدون تغییر حل‌گر
مبنا baseline 811، لاگ کامل V21. برچسب نیاز به تصمیم به معنی تأیید رگرسیون نیست.

- FAILED tests/test_balanced_nutrients.py::test_balanced_fit_on_original_21666_improves_relative_deviation
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: AssertionError: assert 'N_total' not in ['N_NO3', 'N_NH4', 'N_total', 'P', 'K', 'Ca', ...]

- FAILED tests/test_balanced_nutrients.py::test_ammonium_bank_screen_and_expanded_pool
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: assert 10.981488534760851 == 10.1675 ± 0.001 |   

- FAILED tests/test_cli_solver_config.py::test_solver_config_definitions_use_data_backed_defaults
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: AssertionError: assert 'as_targets' == 'n_total_only' |   

- FAILED tests/test_cli_solver_config.py::test_solve_cli_passes_solver_config_overrides
  - وضعیت: مهاجرت V21 تأیید شده
  - شاهد: AttributeError: <module 'horticalc.__main__' from '/workspace/scratch/39258a9c9b85/checkout/src/horticalc/__main__.py'> has no attribute 'resolve_recipe_path'

- FAILED tests/test_cli_solver_config.py::test_solve_cli_keeps_solver_config_optional
  - وضعیت: مهاجرت V21 تأیید شده
  - شاهد: AttributeError: <module 'horticalc.__main__' from '/workspace/scratch/39258a9c9b85/checkout/src/horticalc/__main__.py'> has no attribute 'resolve_recipe_path'

- FAILED tests/test_evaluated_remedies.py::test_lab_21666_map_trial_matches_independent_solve
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: assert 10.981488534760851 == 10.1675 ± 0.001 |   

- FAILED tests/test_independent_nutrients.py::test_independent_nitrogen_and_sulfur_respect_source_water[nnls_tuning]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: assert 21.176470118143698 == 20 ± 2.0e-05 |   

- FAILED tests/test_independent_nutrients.py::test_independent_nitrogen_and_sulfur_respect_source_water[mass_nnls]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: assert 21.176470118143698 == 20 ± 2.0e-05 |   

- FAILED tests/test_independent_nutrients.py::test_independent_nitrogen_and_sulfur_respect_source_water[hierarchical]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: assert 23.9999984 == 20 ± 2.0e-05 |   

- FAILED tests/test_nutrient_bounds.py::test_feasible_constraints_do_not_certify_the_emitted_candidate
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: AssertionError: assert 'targets_missed' == 'feasible' |   

- FAILED tests/test_nutrient_diagnostics.py::test_every_active_profile_reports_all_explicit_targets
  - وضعیت: مهاجرت V21 تأیید شده
  - شاهد: AssertionError: assert 103 == 88

- FAILED tests/test_nutrient_diagnostics.py::test_full_formula_feasibility_proves_incompatible_coupled_targets[hierarchical]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: assert False is True

- FAILED tests/test_nutrient_diagnostics.py::test_unattained_result_is_not_released_even_if_feasible
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: AssertionError: assert 'targets_missed' == 'feasible' |   

- FAILED tests/test_nutrition_head_to_head.py::test_real_well_pepper_head_to_head
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: FileNotFoundError: [Errno 2] No such file or directory: '/tmp/pytest-of-agent/pytest-0/test_real_well_pepper_head_to_0/app/data/water_profiles/agrinest_test_well.yml'

- FAILED tests/test_relative_minimax.py::test_lab_20885_relative_minimax - Asse...
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: AssertionError: assert 'constraints_infeasible' == 'optimized' |   

- FAILED tests/test_relative_minimax.py::test_lab_20885_explicit_no_extra_magnesium
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: assert 0.37284473872366464 <= 0.2

- FAILED tests/test_relative_minimax_bank.py::test_active_formula_bank_relative_dose_reconstruction[unreported]
  - وضعیت: تست شمار قدیمی؛ شمار به تنهایی کافی نیست
  - شاهد: AssertionError: assert 103 == 88

- FAILED tests/test_relative_minimax_bank.py::test_active_formula_bank_relative_dose_reconstruction[excess-water]
  - وضعیت: تست شمار قدیمی؛ شمار به تنهایی کافی نیست
  - شاهد: AssertionError: assert 103 == 88

- FAILED tests/test_solver_mass_nnls.py::test_mass_nnls_respects_explicit_nitrogen_and_sulfur_settings
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: AssertionError: assert 'S' not in {'N_total': -20.0, 'N_NO3': 0.0, 'S': -20.0}

- FAILED tests/test_solver_n_total_governor.py::test_default_nitrogen_objective_mode_is_n_total_only
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: AssertionError: assert 'N_NO3' not in ['N_total', 'N_NO3', 'N_NH4', 'N_UREA']

- FAILED tests/test_solver_n_total_governor.py::test_s_target_is_ignored_by_default_in_nnls_tuning_model
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: AssertionError: assert 'S' not in ['S', 'K']

- FAILED tests/test_solver_validation.py::test_solver_urea_mode_matches_delivered_nitrogen_with_water_and_fixed_doses[0.0-False-mass_nnls]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: assert 0.0016025972540045785 == 0.1 ± 4.3e-10 |   

- FAILED tests/test_solver_validation.py::test_solver_urea_mode_matches_delivered_nitrogen_with_water_and_fixed_doses[0.0-False-hierarchical]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: assert 0.0016025972540045785 == 0.1 ± 4.3e-10 |   

- FAILED tests/test_solver_validation.py::test_solver_urea_mode_matches_delivered_nitrogen_with_water_and_fixed_doses[0.0-False-nnls_tuning]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: assert 0.0016025972540045785 == 0.1 ± 4.3e-10 |   

- FAILED tests/test_solver_validation.py::test_solver_urea_mode_matches_delivered_nitrogen_with_water_and_fixed_doses[0.0-True-mass_nnls]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: KeyError: 'Variable'

- FAILED tests/test_solver_validation.py::test_solver_urea_mode_matches_delivered_nitrogen_with_water_and_fixed_doses[0.0-True-hierarchical]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: KeyError: 'Variable'

- FAILED tests/test_solver_validation.py::test_solver_urea_mode_matches_delivered_nitrogen_with_water_and_fixed_doses[0.0-True-nnls_tuning]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: KeyError: 'Variable'

- FAILED tests/test_solver_validation.py::test_solver_urea_mode_matches_delivered_nitrogen_with_water_and_fixed_doses[0.02-False-mass_nnls]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: KeyError: 'Variable'

- FAILED tests/test_solver_validation.py::test_solver_urea_mode_matches_delivered_nitrogen_with_water_and_fixed_doses[0.02-False-hierarchical]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: KeyError: 'Variable'

- FAILED tests/test_solver_validation.py::test_solver_urea_mode_matches_delivered_nitrogen_with_water_and_fixed_doses[0.02-False-nnls_tuning]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: KeyError: 'Variable'

- FAILED tests/test_solver_validation.py::test_solver_urea_mode_matches_delivered_nitrogen_with_water_and_fixed_doses[0.02-True-mass_nnls]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: KeyError: 'Variable'

- FAILED tests/test_solver_validation.py::test_solver_urea_mode_matches_delivered_nitrogen_with_water_and_fixed_doses[0.02-True-hierarchical]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: KeyError: 'Variable'

- FAILED tests/test_solver_validation.py::test_solver_urea_mode_matches_delivered_nitrogen_with_water_and_fixed_doses[0.02-True-nnls_tuning]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: KeyError: 'Variable'

- FAILED tests/test_solver_validation.py::test_zero_nitrogen_form_target_remains_an_objective[True-0.5]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: IndexError: list index out of range

- FAILED tests/test_solver_validation.py::test_zero_nitrogen_form_target_remains_an_objective[False-1.0]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: IndexError: list index out of range

- FAILED tests/test_solver_validation.py::test_tuning_scores_zero_nitrogen_objectives[False-1.0-0.5-NH4-N_NH4]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: IndexError: list index out of range

- FAILED tests/test_solver_validation.py::test_tuning_scores_zero_nitrogen_objectives[False-1.0-0.5-UREA-N_UREA]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: IndexError: list index out of range

- FAILED tests/test_solver_validation.py::test_tuning_scores_zero_nitrogen_objectives[True-1.0-9.999000099990002e-05-NH4-N_NH4]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: IndexError: list index out of range

- FAILED tests/test_solver_validation.py::test_tuning_scores_zero_nitrogen_objectives[True-1.0-9.999000099990002e-05-UREA-N_UREA]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: IndexError: list index out of range

- FAILED tests/test_solver_validation.py::test_tuning_scores_zero_nitrogen_objectives[True-2.0-0.00039984006397441024-NH4-N_NH4]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: IndexError: list index out of range

- FAILED tests/test_solver_validation.py::test_tuning_scores_zero_nitrogen_objectives[True-2.0-0.00039984006397441024-UREA-N_UREA]
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: IndexError: list index out of range

- FAILED tests/test_solver_validation.py::test_zero_objective_tuning_accounts_for_fixed_doses_and_water
  - وضعیت: نیاز به تصمیم مالک؛ بدون تغییر علم
  - شاهد: AssertionError: assert {'Fixed ammonium': 0.1} == approx({'Mixe....1 ± 1.0e-10}) |   
