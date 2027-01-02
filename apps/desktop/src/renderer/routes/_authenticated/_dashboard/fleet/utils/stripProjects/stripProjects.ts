/** The projects the narrow sidebar has a letter for: those under no heading folded in the wide one. */
export function stripProjects<Project extends { groupId: string | null }>(
	projects: readonly Project[],
	foldedGroupIds: ReadonlySet<string | null>,
): Project[] {
	return projects.filter(({ groupId }) => !foldedGroupIds.has(groupId));
}
