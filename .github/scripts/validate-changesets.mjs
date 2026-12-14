import { getReleasePlan } from '@changesets/get-release-plan'

const plan = await getReleasePlan(process.cwd())
console.log(
  `Validated ${plan.changesets.length} Changesets and ${plan.releases.filter((release) => release.type !== 'none').length} planned releases.`,
)
