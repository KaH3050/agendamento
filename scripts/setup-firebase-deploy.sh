#!/usr/bin/env bash
# Run once, in Google Cloud Shell, to let GitHub Actions publish to Firebase.
#
# GitHub proves who it is with a short-lived token (OpenID Connect), so there is
# no password or key file to store or leak. Only this repository is accepted,
# and the account it acts as can do little besides publishing the site.
set -euo pipefail

PROJECT=agenda-kaique
# The repository's number (KaH3050/agendamento). A name could be reused by
# someone else if the repository were ever deleted; the number cannot.
REPOSITORY_ID=1503360965
ACCOUNT="github-deploy@$PROJECT.iam.gserviceaccount.com"

gcloud config set project "$PROJECT"
gcloud services enable iam.googleapis.com iamcredentials.googleapis.com \
  sts.googleapis.com firebasehosting.googleapis.com

gcloud iam service-accounts create github-deploy --display-name="GitHub Actions deploy"

gcloud iam workload-identity-pools create github --location=global
gcloud iam workload-identity-pools providers create-oidc agendamento \
  --location=global --workload-identity-pool=github \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping=google.subject=assertion.sub,attribute.repository_id=assertion.repository_id \
  --attribute-condition="assertion.repository_id == '$REPOSITORY_ID'"

# The publishing role, and the two the Firebase command line needs to run.
for role in firebasehosting.admin serviceusage.serviceUsageConsumer serviceusage.apiKeysViewer; do
  gcloud projects add-iam-policy-binding "$PROJECT" --condition=None --format=none \
    --member="serviceAccount:$ACCOUNT" --role="roles/$role"
done

NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')
POOL="projects/$NUMBER/locations/global/workloadIdentityPools/github"
gcloud iam service-accounts add-iam-policy-binding "$ACCOUNT" --format=none \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/$POOL/attribute.repository_id/$REPOSITORY_ID"

echo "FIREBASE_WORKLOAD_PROVIDER = $POOL/providers/agendamento"
