import { httpsCallable } from "firebase/functions";
import { functions } from "../firebase";

let refreshOrderPaymentStatusCallable;

const getRefreshOrderPaymentStatusCallable = () => {
  if (!refreshOrderPaymentStatusCallable) {
    refreshOrderPaymentStatusCallable = httpsCallable(
      functions,
      "refreshOrderPaymentStatus"
    );
  }
  return refreshOrderPaymentStatusCallable;
};

export const refreshOrderPaymentStatus = async (orderIds = []) => {
  if (!Array.isArray(orderIds) || orderIds.length === 0) {
    return { results: [] };
  }

  try {
    const callable = getRefreshOrderPaymentStatusCallable();
    const { data } = await callable({ orderIds });

    if (data && typeof data === "object") {
      if (
        Object.prototype.hasOwnProperty.call(data, "result") &&
        data.result
      ) {
        return data.result;
      }
      return data;
    }

    return {};
  } catch (err) {
    const message =
      err?.message ||
      (typeof err?.details === "string" ? err.details : null) ||
      (typeof err === "string" ? err : null) ||
      "Failed to refresh order payment status";
    throw new Error(message);
  }
};
