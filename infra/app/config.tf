# サーバーが起動時に読む値。user_data に直接書くと、値を変えるたびにサーバーが作り直しになる

locals {
  ssm_prefix = "/${var.name}"
}

# CloudFront がオリジンに付ける合言葉。利用者が入力するものではない。
# CloudFront の設定に必要なので tfstate に残る(設計書 9 章)
resource "random_password" "origin_secret" {
  length  = 48
  special = false
}

resource "aws_ssm_parameter" "origin_secret" {
  name  = "${local.ssm_prefix}/origin-secret"
  type  = "SecureString"
  value = random_password.origin_secret.result
}

resource "aws_ssm_parameter" "db_host" {
  name  = "${local.ssm_prefix}/db-host"
  type  = "String"
  value = aws_db_instance.main.address
}

resource "aws_ssm_parameter" "db_username" {
  name  = "${local.ssm_prefix}/db-username"
  type  = "String"
  value = aws_db_instance.main.username
}

resource "aws_ssm_parameter" "db_password" {
  name = "${local.ssm_prefix}/db-password"
  type = "SecureString"

  value_wo         = ephemeral.random_password.db.result
  value_wo_version = var.db_password_version
}
