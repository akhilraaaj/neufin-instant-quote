// THE IES ADAPTER: the only file the rest of the app uses to talk to IES.
// Today it calls the mock issuer and wallet. A live integration would replace this file's
// internals (plus onboarding and credential-format work), not the screens or the database.
import { MOCK_OTP } from "./mock-ies/fixtures";
import { getIssuerPublicKey, ISSUER_ID, registryLookup } from "./mock-ies/issuer";
import { presentCredentials } from "./mock-ies/wallet";

export const ies = {
  lookupConnection(consumerNo: string) {
    const rec = registryLookup(consumerNo);
    if (!rec) return null;
    return {
      consumerNo: rec.consumerNo,
      companyName: rec.companyName,
      tariffCategory: rec.tariffCategory,
      contractDemandKva: rec.contractDemandKva,
      registeredMobile: rec.registeredMobile,
    };
  },

  /** Mock ownership challenge: proves the user may share this site's data. */
  checkOtp(consumerNo: string, otp: string) {
    return !!registryLookup(consumerNo) && otp.trim() === MOCK_OTP;
  },

  /** Customer allowed sharing: their wallet presents the credentials in scope. */
  requestPresentation(consumerNo: string, scope: string[]) {
    return presentCredentials(consumerNo, scope);
  },

  trustedIssuer: { id: ISSUER_ID, get publicKey() { return getIssuerPublicKey(); } },
};
