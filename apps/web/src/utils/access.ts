export function hasManageAccess(role: string): boolean {
  return role === "owner" || role === "admin";
}
