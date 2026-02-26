# AWS Deployment Guide — AI FAQ Chatbot

Deploy the backend to **ECS Fargate** and the frontend to **S3** (static website hosting).

All commands are **PowerShell-compatible** for Windows 11.

---

## Prerequisites

1. **Docker Desktop** — [Download](https://www.docker.com/products/docker-desktop/) (enable WSL2 backend)
2. **AWS CLI** — [Download](https://awscli.amazonaws.com/AWSCLIV2.msi)

Configure AWS CLI:
```powershell
aws configure
```
Enter your Access Key ID, Secret Access Key, region (`us-east-1`), and output format (`json`).

> To create access keys: AWS Console > IAM > Users > Your User > Security Credentials > Create Access Key

Set session variables:
```powershell
$REGION = "us-east-1"
$ACCOUNT_ID = (aws sts get-caller-identity --query Account --output text)
echo "Account ID: $ACCOUNT_ID"
```

---

## Part 1: Deploy Backend to ECS Fargate

### Step 1 — Build and Test Docker Image
```powershell
cd ai-faq-chatbot\backend
docker build -t faq-chatbot-backend .
docker run -p 3000:3000 --env-file .env faq-chatbot-backend
```
Test in another terminal:
```powershell
curl http://localhost:3000/health
curl -X POST http://localhost:3000/chat -H "Content-Type: application/json" -d '{"message": "What is your return policy?"}'
```
Press `Ctrl+C` to stop.

### Step 2 — Push Image to ECR
```powershell
# Create repository
aws ecr create-repository --repository-name faq-chatbot-backend --region $REGION

# Login to ECR
aws ecr get-login-password --region $REGION | docker login --username AWS --password-stdin "$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com"

# Tag and push
docker tag faq-chatbot-backend:latest "$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/faq-chatbot-backend:latest"
docker push "$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/faq-chatbot-backend:latest"
```

### Step 3 — Store OpenAI API Key in SSM
```powershell
aws ssm put-parameter `
  --name "/faq-chatbot/OPENAI_API_KEY" `
  --value "sk-your-actual-key-here" `
  --type SecureString `
  --region $REGION
```
> Replace `sk-your-actual-key-here` with your real key.

### Step 4 — Create IAM Role for ECS
```powershell
@'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Service": "ecs-tasks.amazonaws.com" },
      "Action": "sts:AssumeRole"
    }
  ]
}
'@ | Out-File -Encoding utf8 trust-policy.json

aws iam create-role --role-name ecsTaskExecutionRole --assume-role-policy-document file://trust-policy.json
aws iam attach-role-policy --role-name ecsTaskExecutionRole --policy-arn arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy
aws iam attach-role-policy --role-name ecsTaskExecutionRole --policy-arn arn:aws:iam::aws:policy/AmazonSSMReadOnlyAccess
```

### Step 5 — Create Log Group and Register Task
```powershell
aws logs create-log-group --log-group-name /ecs/faq-chatbot --region $REGION
```

Open `infra/task-definition.json` and replace:
- `<YOUR_ACCOUNT_ID>` → your AWS account ID
- `<YOUR_REGION>` → your region (e.g., `us-east-1`)

```powershell
aws ecs register-task-definition --cli-input-json file://infra/task-definition.json --region $REGION
```

### Step 6 — Create Cluster, VPC, Security Group, and Service
```powershell
# Create cluster
aws ecs create-cluster --cluster-name faq-chatbot-cluster --region $REGION

# Get default VPC and subnet
$VPC_ID = (aws ec2 describe-vpcs --filters "Name=isDefault,Values=true" --query "Vpcs[0].VpcId" --output text --region $REGION)
$SUBNET_ID = (aws ec2 describe-subnets --filters "Name=vpc-id,Values=$VPC_ID" "Name=default-for-az,Values=true" --query "Subnets[0].SubnetId" --output text --region $REGION)

# Create security group (allow port 3000)
$SG_ID = (aws ec2 create-security-group --group-name faq-chatbot-sg --description "FAQ Chatbot SG" --vpc-id $VPC_ID --query "GroupId" --output text --region $REGION)
aws ec2 authorize-security-group-ingress --group-id $SG_ID --protocol tcp --port 3000 --cidr 0.0.0.0/0 --region $REGION

# Launch the service
aws ecs create-service `
  --cluster faq-chatbot-cluster `
  --service-name faq-chatbot-service `
  --task-definition faq-chatbot-task `
  --desired-count 1 `
  --launch-type FARGATE `
  --network-configuration "awsvpcConfiguration={subnets=[$SUBNET_ID],securityGroups=[$SG_ID],assignPublicIp=ENABLED}" `
  --region $REGION
```

### Step 7 — Get Backend Public IP
Wait ~1-2 minutes, then:
```powershell
$TASK_ARN = (aws ecs list-tasks --cluster faq-chatbot-cluster --service-name faq-chatbot-service --query "taskArns[0]" --output text --region $REGION)
$ENI_ID = (aws ecs describe-tasks --cluster faq-chatbot-cluster --tasks $TASK_ARN --query "tasks[0].attachments[0].details[?name=='networkInterfaceId'].value" --output text --region $REGION)
$BACKEND_IP = (aws ec2 describe-network-interfaces --network-interface-ids $ENI_ID --query "NetworkInterfaces[0].Association.PublicIp" --output text --region $REGION)
echo "Backend URL: http://${BACKEND_IP}:3000"
```

Verify:
```powershell
curl "http://${BACKEND_IP}:3000/health"
# Expected: {"status":"ok"}
```

---

## Part 2: Deploy Frontend to S3 (Static Website)

### Step 1 — Build Frontend
```powershell
cd ai-faq-chatbot\frontend
$env:VITE_API_URL = "http://${BACKEND_IP}:3000"
npm run build
```

### Step 2 — Create S3 Bucket with Website Hosting
```powershell
$BUCKET_NAME = "faq-chatbot-frontend-$(Get-Random)"
echo "Bucket: $BUCKET_NAME"

# Create bucket
aws s3 mb "s3://$BUCKET_NAME" --region $REGION

# Enable static website hosting
aws s3 website "s3://$BUCKET_NAME" --index-document index.html --error-document index.html
```

### Step 3 — Make Bucket Public
```powershell
# Disable block public access
aws s3api put-public-access-block `
  --bucket $BUCKET_NAME `
  --public-access-block-configuration "BlockPublicAcls=false,IgnorePublicAcls=false,BlockPublicPolicy=false,RestrictPublicBuckets=false"

# Add public read policy
@"
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PublicReadGetObject",
      "Effect": "Allow",
      "Principal": "*",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::$BUCKET_NAME/*"
    }
  ]
}
"@ | Out-File -Encoding utf8 bucket-policy.json

aws s3api put-bucket-policy --bucket $BUCKET_NAME --policy file://bucket-policy.json
```

### Step 4 — Upload and Verify
```powershell
aws s3 sync dist/ "s3://$BUCKET_NAME" --delete
```

Your frontend is live at:
```
http://<BUCKET_NAME>.s3-website-<REGION>.amazonaws.com
```
Example: `http://faq-chatbot-frontend-12345.s3-website-us-east-1.amazonaws.com`

### Step 5 — Update Backend CORS
Update `ALLOWED_ORIGINS` in `infra/task-definition.json` to include your S3 website URL, then redeploy:
```powershell
aws ecs register-task-definition --cli-input-json file://infra/task-definition.json --region $REGION
aws ecs update-service --cluster faq-chatbot-cluster --service-name faq-chatbot-service --task-definition faq-chatbot-task --force-new-deployment --region $REGION
```

---

## Updating the Application

### Update Backend
```powershell
cd ai-faq-chatbot\backend
docker build -t faq-chatbot-backend .
docker tag faq-chatbot-backend:latest "$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/faq-chatbot-backend:latest"
docker push "$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/faq-chatbot-backend:latest"
aws ecs update-service --cluster faq-chatbot-cluster --service-name faq-chatbot-service --force-new-deployment --region $REGION
```

### Update Frontend
```powershell
cd ai-faq-chatbot\frontend
$env:VITE_API_URL = "http://<BACKEND_IP>:3000"
npm run build
aws s3 sync dist/ "s3://$BUCKET_NAME" --delete
```

---

## Save Money: Stop Fargate When Not Using
```powershell
# Stop (scale to 0)
aws ecs update-service --cluster faq-chatbot-cluster --service-name faq-chatbot-service --desired-count 0 --region $REGION

# Start again (scale to 1)
aws ecs update-service --cluster faq-chatbot-cluster --service-name faq-chatbot-service --desired-count 1 --region $REGION
```

---

## Cost (Estimated Monthly)

| Service | Cost |
|---------|------|
| ECR | $0.00 (free tier) |
| ECS Fargate (0.25 vCPU, 0.5 GB) | ~$9.00 (stop when not using!) |
| S3 | ~$0.02 |
| CloudWatch Logs | ~$0.50 |
| SSM Parameter Store | $0.00 |
| **Total** | **~$10/month** |

---

## Cleanup (Delete Everything)
```powershell
# Delete ECS
aws ecs update-service --cluster faq-chatbot-cluster --service-name faq-chatbot-service --desired-count 0 --region $REGION
aws ecs delete-service --cluster faq-chatbot-cluster --service-name faq-chatbot-service --force --region $REGION
aws ecs delete-cluster --cluster faq-chatbot-cluster --region $REGION

# Delete ECR
aws ecr delete-repository --repository-name faq-chatbot-backend --force --region $REGION

# Delete S3
aws s3 rb "s3://$BUCKET_NAME" --force

# Delete Security Group
aws ec2 delete-security-group --group-id $SG_ID --region $REGION

# Delete SSM Parameter
aws ssm delete-parameter --name "/faq-chatbot/OPENAI_API_KEY" --region $REGION

# Delete CloudWatch Logs
aws logs delete-log-group --log-group-name /ecs/faq-chatbot --region $REGION

# Delete IAM Role
aws iam detach-role-policy --role-name ecsTaskExecutionRole --policy-arn arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy
aws iam detach-role-policy --role-name ecsTaskExecutionRole --policy-arn arn:aws:iam::aws:policy/AmazonSSMReadOnlyAccess
aws iam delete-role --role-name ecsTaskExecutionRole

# Clean up temp files
Remove-Item trust-policy.json, bucket-policy.json -ErrorAction SilentlyContinue
```

---

## Troubleshooting

**Backend task keeps stopping** — Check logs:
```powershell
aws logs get-log-events --log-group-name /ecs/faq-chatbot --log-stream-name ecs/faq-chatbot-backend/<task-id> --region $REGION
```

**Cannot connect to backend** — Check security group allows port 3000, and task has `assignPublicIp=ENABLED`.

**Frontend loads but chat doesn't work** — Check browser DevTools (F12) for CORS errors. Update `ALLOWED_ORIGINS` in task definition to match your S3 website URL.

---

## Next Steps (Future)
- Add **CloudFront** in front of S3 for HTTPS, caching, and a custom domain
- Add a **custom domain** with Route 53
- Add **HTTPS** to the backend with an Application Load Balancer
