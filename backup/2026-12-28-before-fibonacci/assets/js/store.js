const PFX = 'cl_';

export const store = {
  get(k, def = null) {
    try {
      const v = localStorage.getItem(PFX + k);
      return v == null ? def : JSON.parse(v);
    } catch {
      return def;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(PFX + k, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  },
};
