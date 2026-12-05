/**
 * Thin re-export of the shared exact BFS solver & validator (`src/shared/solver.ts`)
 * so existing scripts and test imports keep working unchanged.
 */
export {
  countSolutions,
  encodeStateKey,
  findNaivePlan,
  solveLevel,
  validateLevelSchema,
  type LevelSchemaValidationResult,
  type SolveResult,
} from '../src/shared/solver';
