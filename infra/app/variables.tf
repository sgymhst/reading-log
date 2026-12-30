# 値は docs/AWS構成設計書.md の 4 章

variable "region" {
  description = "AWS リージョン。このアカウントで使えるのはシドニーだけ"
  type        = string
  default     = "ap-southeast-2"
}

variable "name" {
  description = "リソース名の接頭辞"
  type        = string
  default     = "reading-log"
}

variable "instance_type" {
  description = "EC2 の種類"
  type        = string
  default     = "t3.micro"
}

variable "db_instance_class" {
  description = "RDS の種類"
  type        = string
  default     = "db.t4g.micro"
}

variable "db_engine_version" {
  description = "RDS の PostgreSQL の版"
  type        = string
  default     = "18.7"
}

variable "db_password_version" {
  description = "DB パスワードを作り直したいときだけ 1 つ増やす"
  type        = number
  default     = 1
}

variable "node_version" {
  description = "EC2 に入れる Node.js の版。手元のビルドとそろえる"
  type        = string
  default     = "26.13.1"
}

variable "node_sha256" {
  description = "node-v<版>-linux-x64.tar.xz のハッシュ値(nodejs.org の SHASUMS256.txt)。版を変えたら一緒に変える"
  type        = string
  default     = "5c063e46bab0fbc1c17cc445d7ff129cbdcd0471be6ed83b6ab864f8143bc864"
}
