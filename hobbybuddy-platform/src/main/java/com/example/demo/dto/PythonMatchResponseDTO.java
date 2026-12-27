package com.example.demo.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

/**
 * DTO matching the FastAPI /calculate-match response contract exactly:
 *   best_match_id, compatibility_score, match_label,
 *   shared_strengths, complementary_traits.
 * Internal service-to-service only: the numeric rank is used to sort and
 * is never forwarded in a user-facing payload.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public class PythonMatchResponseDTO {

    @JsonProperty("best_match_id")
    private Long bestMatchId;

    @JsonProperty("compatibility_score")
    private int internalRank;

    @JsonProperty("match_label")
    private String matchLabel;

    @JsonProperty("shared_strengths")
    private List<String> sharedStrengths;

    @JsonProperty("complementary_traits")
    private List<String> complementaryTraits;

    public PythonMatchResponseDTO() {
    }

    public Long getBestMatchId() { return bestMatchId; }
    public void setBestMatchId(Long bestMatchId) { this.bestMatchId = bestMatchId; }

    public int getInternalRank() { return internalRank; }
    public void setInternalRank(int internalRank) { this.internalRank = internalRank; }

    public String getMatchLabel() { return matchLabel; }
    public void setMatchLabel(String matchLabel) { this.matchLabel = matchLabel; }

    public List<String> getSharedStrengths() { return sharedStrengths; }
    public void setSharedStrengths(List<String> sharedStrengths) { this.sharedStrengths = sharedStrengths; }

    public List<String> getComplementaryTraits() { return complementaryTraits; }
    public void setComplementaryTraits(List<String> complementaryTraits) { this.complementaryTraits = complementaryTraits; }

}
