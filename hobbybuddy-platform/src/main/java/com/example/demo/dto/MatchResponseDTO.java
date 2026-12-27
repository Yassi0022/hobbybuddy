package com.example.demo.dto;

import java.util.List;

/**
 * A match as shown to users. Qualitative only: label, shared strengths and
 * complementary traits. The numeric ranking score stays inside
 * MatchingService and is never serialised to users (product rule: users
 * never see matching numbers or percentages).
 */
public class MatchResponseDTO {
    private Long id;
    private String name;
    private String archetype;
    private String hobbies;
    private String matchLabel;
    private List<String> sharedStrengths;
    private List<String> complementaryTraits;

    public MatchResponseDTO() {}

    public MatchResponseDTO(String name, String archetype, String hobbies) {
        this.name = name;
        this.archetype = archetype;
        this.hobbies = hobbies;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getArchetype() { return archetype; }
    public void setArchetype(String archetype) { this.archetype = archetype; }
    public String getHobbies() { return hobbies; }
    public void setHobbies(String hobbies) { this.hobbies = hobbies; }
    public String getMatchLabel() { return matchLabel; }
    public void setMatchLabel(String matchLabel) { this.matchLabel = matchLabel; }
    public List<String> getSharedStrengths() { return sharedStrengths; }
    public void setSharedStrengths(List<String> sharedStrengths) { this.sharedStrengths = sharedStrengths; }
    public List<String> getComplementaryTraits() { return complementaryTraits; }
    public void setComplementaryTraits(List<String> complementaryTraits) { this.complementaryTraits = complementaryTraits; }
}
