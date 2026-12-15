import { useEffect, useState } from "react"
import { deliveryAPI } from "@food/api"

/**
 * Salary-based riders (set by the admin) are paid a fixed salary, so the
 * delivery panel hides their earnings, pocket balance, payouts and bank details.
 * COD amounts to collect / deposit are company cash and stay visible.
 */

const STORAGE_KEY = "delivery_user"
const CHANGE_EVENT = "deliveryPayoutTypeChanged"

const readStoredPayoutType = () => {
  try {
    const user = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null")
    return user?.payoutType === "salary" ? "salary" : "per_order"
  } catch {
    return "per_order"
  }
}

/** Remember the payout type and tell every mounted screen. */
export const setRiderPayoutType = (payoutType) => {
  const value = payoutType === "salary" ? "salary" : "per_order"
  try {
    const user = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") || {}
    if (user.payoutType !== value) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...user, payoutType: value }))
    }
  } catch {
    /* storage unavailable: the event below still updates the screens */
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { payoutType: value } }))
}

/** Synchronous check (last known value), for non-React code. */
export const isSalaryRiderNow = () => readStoredPayoutType() === "salary"

let refreshInFlight = null
const refreshPayoutType = () => {
  if (!refreshInFlight) {
    refreshInFlight = deliveryAPI
      .getMe()
      .then((res) => {
        const user = res?.data?.data?.user ?? res?.data?.user
        if (user) setRiderPayoutType(user.payoutType)
      })
      .catch(() => {})
      .finally(() => {
        refreshInFlight = null
      })
  }
  return refreshInFlight
}

/** True when the logged-in rider is salary based. */
export default function useSalaryRider() {
  const [isSalary, setIsSalary] = useState(() => readStoredPayoutType() === "salary")

  useEffect(() => {
    const onChange = (e) => setIsSalary(e?.detail?.payoutType === "salary")
    window.addEventListener(CHANGE_EVENT, onChange)
    refreshPayoutType()
    return () => window.removeEventListener(CHANGE_EVENT, onChange)
  }, [])

  return isSalary
}
