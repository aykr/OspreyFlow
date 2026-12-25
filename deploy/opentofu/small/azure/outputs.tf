# What the install needs next, and what the client points their DNS name at. The same names as the
# AWS module's where the two mean the same thing.

output "address" {
  description = "Point the domain's A records (the name and id.) here."
  value       = azurerm_public_ip.server.ip_address
}

output "domain" {
  value = var.domain
}

output "database_host" {
  value = azurerm_postgresql_flexible_server.main.fqdn
}

output "database_password_secret" {
  description = "Where Key Vault keeps the database password."
  value       = azurerm_key_vault_secret.database_password.versionless_id
}

output "media_account" {
  value = azurerm_storage_account.media.name
}

output "media_container" {
  value = azurerm_storage_container.media.name
}

output "key_vault" {
  description = "The vault's name: the first administrator's code is its first-admin-code secret."
  value       = azurerm_key_vault.main.name
}

output "install_answers" {
  description = "What the server's first boot installs from (no secret in it)."
  value       = yamlencode(local.answers)
}

output "server" {
  value = azurerm_linux_virtual_machine.server.id
}

output "operator_access" {
  description = "Which networks the media account and the key vault take, and what to do when that changes."
  value       = <<-EOT
    The media account and the key vault take the server's subnet and ${join(", ", local.operator_cidrs)} alone.
    OpenTofu reads and writes them from the machine it runs on, so that machine's public address must be
    in operator_cidrs. When it changes, OpenTofu stops with ForbiddenByFirewall, AuthorizationFailure or
    "Client address is not authorized". Adding the new address to operator_cidrs alone is not enough
    once the vault holds its secrets: run again, OpenTofu first reads them from the refused address and
    stops the same way. First add it to the two stores' rules with Azure's command line (the rules are
    Azure's management side, which the stores' own rules do not refuse):
      az keyvault network-rule add --resource-group ${azurerm_resource_group.main.name} --name ${azurerm_key_vault.main.name} --ip-address <your-address>/32
      az storage account network-rule add --resource-group ${azurerm_resource_group.main.name} --account-name ${azurerm_storage_account.media.name} --ip-address <your-address>
    then add it to operator_cidrs, take out the address you no longer use, and run the install again.
    This is untried against a real Azure deployment; the administration guide's section 5.1 says more.
  EOT
}
