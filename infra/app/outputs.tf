output "site_url" {
  description = "公開の URL"
  value       = "https://${aws_cloudfront_distribution.main.domain_name}"
}

output "origin_dns" {
  description = "EC2 の固定 IP の DNS 名。直接開けないことの確認に使う"
  value       = aws_eip.app.public_dns
}

output "artifacts_bucket" {
  description = "ビルドした成果物の置き場"
  value       = aws_s3_bucket.artifacts.bucket
}

output "instance_id" {
  description = "EC2 の ID"
  value       = aws_instance.app.id
}
