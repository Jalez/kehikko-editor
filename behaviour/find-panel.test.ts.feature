Feature: Editor find panel

  @UC-EDITOR-8
  Scenario: I change search options
    When I change search options
    Then case and word boundaries and regular expressions change matches

  @UC-EDITOR-9
  Scenario: I replace all matches
    When I replace all matches
    Then every match changes in one operation
