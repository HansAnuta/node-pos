export const verifyTenant = (req, res, next) => {
  // In a real app, this ID comes from a JWT token
  const tenantId = req.headers['x-tenant-id']; 
  
  if (!tenantId) {
    return res.status(403).json({ error: "No Tenant ID provided" });
  }
  
  req.tenantId = tenantId;
  next();
};