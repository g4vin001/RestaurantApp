-- An active grant is separate from restaurant membership and platform administration.
CREATE TABLE "RestaurantValidator" (
  "id" UUID PRIMARY KEY,
  "profileId" UUID NOT NULL REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "email" TEXT NOT NULL,
  "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "RestaurantValidator_profileId_key" ON "RestaurantValidator"("profileId");
ALTER TABLE "RestaurantValidator" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "RestaurantValidator" FROM PUBLIC, anon, authenticated;
