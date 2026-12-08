// MOCK consumer wallet (stands in for DigiLocker). It holds the credentials the utility issued
// and, once the customer clicks Allow, presents ONLY the ones in the consent scope.
import type { SignedCredential } from "../credentials";
import { issueCredentials } from "./issuer";

export function presentCredentials(consumerNo: string, scope: string[]): SignedCredential[] {
  const held = issueCredentials(consumerNo);
  return held.filter((c) => scope.includes(c.credential.type));
}
