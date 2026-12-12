package contracts

import gocontracts "github.com/craft-universe/craft/packages/go-contracts"

type SchemaVersion = gocontracts.SchemaVersion
type WorkspaceApp = gocontracts.WorkspaceApp
type WorkspaceRegistry = gocontracts.WorkspaceRegistry

func LoadSchemaVersion() (*SchemaVersion, error) {
	return gocontracts.LoadSchemaVersion()
}

func LoadWorkspaceRegistry() (*WorkspaceRegistry, error) {
	return gocontracts.LoadWorkspaceRegistry()
}

func VerifyBundleIntegrity() (*SchemaVersion, error) {
	return gocontracts.VerifyBundleIntegrity()
}
