Feature: Editor save

  @UC-EDITOR-7
  Scenario: I save after another writer changes the file
    When I save after another writer changes the file
    Then the editor protects the newer content
