import { useState, useEffect } from 'react';

const STORAGE_KEY = 'pos_total_sales_auth_unlocked';
const AUTH_EVENT = 'pos_total_sales_auth_changed';

const CASH_DRAWER_STORAGE_KEY = 'pos_cash_drawer_auth_unlocked';
const CASH_DRAWER_AUTH_EVENT = 'pos_cash_drawer_auth_changed';

const AUDIT_LOG_STORAGE_KEY = 'pos_audit_log_auth_unlocked';
const AUDIT_LOG_AUTH_EVENT = 'pos_audit_log_auth_changed';

const HMRC_ACCOUNTS_STORAGE_KEY = 'pos_hmrc_accounts_auth_unlocked';
const HMRC_ACCOUNTS_AUTH_EVENT = 'pos_hmrc_accounts_auth_changed';

export function isTotalSalesUnlocked(): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setTotalSalesUnlocked(unlocked: boolean) {
  try {
    if (unlocked) {
      sessionStorage.setItem(STORAGE_KEY, 'true');
    } else {
      sessionStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(CASH_DRAWER_STORAGE_KEY);
      sessionStorage.removeItem(AUDIT_LOG_STORAGE_KEY);
      sessionStorage.removeItem(HMRC_ACCOUNTS_STORAGE_KEY);
      window.dispatchEvent(new Event(CASH_DRAWER_AUTH_EVENT));
      window.dispatchEvent(new Event(AUDIT_LOG_AUTH_EVENT));
      window.dispatchEvent(new Event(HMRC_ACCOUNTS_AUTH_EVENT));
    }
    window.dispatchEvent(new Event(AUTH_EVENT));
  } catch (e) {
    console.warn('Could not update session auth:', e);
  }
}

export function verifyTotalSalesCode(code: string): boolean {
  return code.trim() === '0907';
}

export function useTotalSalesAuth() {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => isTotalSalesUnlocked());

  useEffect(() => {
    const handleAuthChange = () => {
      setIsUnlocked(isTotalSalesUnlocked());
    };
    window.addEventListener(AUTH_EVENT, handleAuthChange);
    return () => window.removeEventListener(AUTH_EVENT, handleAuthChange);
  }, []);

  const unlock = (code: string): boolean => {
    if (verifyTotalSalesCode(code)) {
      setTotalSalesUnlocked(true);
      return true;
    }
    return false;
  };

  const lock = () => {
    setTotalSalesUnlocked(false);
  };

  return { isUnlocked, unlock, lock };
}

export function isCashDrawerUnlocked(): boolean {
  try {
    return sessionStorage.getItem(CASH_DRAWER_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setCashDrawerUnlocked(unlocked: boolean) {
  try {
    if (unlocked) {
      sessionStorage.setItem(CASH_DRAWER_STORAGE_KEY, 'true');
    } else {
      sessionStorage.removeItem(CASH_DRAWER_STORAGE_KEY);
    }
    window.dispatchEvent(new Event(CASH_DRAWER_AUTH_EVENT));
  } catch (e) {
    console.warn('Could not update cash drawer session auth:', e);
  }
}

export function verifyCashDrawerCode(code: string): boolean {
  return code.trim() === '2703';
}

export function useCashDrawerAuth() {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => isCashDrawerUnlocked());

  useEffect(() => {
    const handleAuthChange = () => {
      setIsUnlocked(isCashDrawerUnlocked());
    };
    window.addEventListener(CASH_DRAWER_AUTH_EVENT, handleAuthChange);
    return () => window.removeEventListener(CASH_DRAWER_AUTH_EVENT, handleAuthChange);
  }, []);

  const unlock = (code: string): boolean => {
    if (verifyCashDrawerCode(code)) {
      setCashDrawerUnlocked(true);
      return true;
    }
    return false;
  };

  const lock = () => {
    setCashDrawerUnlocked(false);
  };

  return { isUnlocked, unlock, lock };
}

export function isAuditLogUnlocked(): boolean {
  try {
    return sessionStorage.getItem(AUDIT_LOG_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAuditLogUnlocked(unlocked: boolean) {
  try {
    if (unlocked) {
      sessionStorage.setItem(AUDIT_LOG_STORAGE_KEY, 'true');
    } else {
      sessionStorage.removeItem(AUDIT_LOG_STORAGE_KEY);
    }
    window.dispatchEvent(new Event(AUDIT_LOG_AUTH_EVENT));
  } catch (e) {
    console.warn('Could not update audit log session auth:', e);
  }
}

export function verifyAuditLogCode(code: string): boolean {
  return code.trim() === '2703';
}

export function useAuditLogAuth() {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => isAuditLogUnlocked());

  useEffect(() => {
    const handleAuthChange = () => {
      setIsUnlocked(isAuditLogUnlocked());
    };
    window.addEventListener(AUDIT_LOG_AUTH_EVENT, handleAuthChange);
    return () => window.removeEventListener(AUDIT_LOG_AUTH_EVENT, handleAuthChange);
  }, []);

  const unlock = (code: string): boolean => {
    if (verifyAuditLogCode(code)) {
      setAuditLogUnlocked(true);
      return true;
    }
    return false;
  };

  const lock = () => {
    setAuditLogUnlocked(false);
  };

  return { isUnlocked, unlock, lock };
}

export function isHmrcAccountsUnlocked(): boolean {
  try {
    return sessionStorage.getItem(HMRC_ACCOUNTS_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setHmrcAccountsUnlocked(unlocked: boolean) {
  try {
    if (unlocked) {
      sessionStorage.setItem(HMRC_ACCOUNTS_STORAGE_KEY, 'true');
    } else {
      sessionStorage.removeItem(HMRC_ACCOUNTS_STORAGE_KEY);
    }
    window.dispatchEvent(new Event(HMRC_ACCOUNTS_AUTH_EVENT));
  } catch (e) {
    console.warn('Could not update HMRC accounts session auth:', e);
  }
}

export function verifyHmrcAccountsCode(code: string): boolean {
  return code.trim() === '2703';
}

export function useHmrcAccountsAuth() {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => isHmrcAccountsUnlocked());

  useEffect(() => {
    const handleAuthChange = () => {
      setIsUnlocked(isHmrcAccountsUnlocked());
    };
    window.addEventListener(HMRC_ACCOUNTS_AUTH_EVENT, handleAuthChange);
    return () => window.removeEventListener(HMRC_ACCOUNTS_AUTH_EVENT, handleAuthChange);
  }, []);

  const unlock = (code: string): boolean => {
    if (verifyHmrcAccountsCode(code)) {
      setHmrcAccountsUnlocked(true);
      return true;
    }
    return false;
  };

  const lock = () => {
    setHmrcAccountsUnlocked(false);
  };

  return { isUnlocked, unlock, lock };
}
